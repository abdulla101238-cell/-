'use strict';
const T = require('./time');
const { hashPassword, verifyPassword } = require('./crypto');

const ID_LENGTH = 9;

const DEFAULT_SETTINGS = {
  systemName: 'كنترول الحد',
  systemNameEn: 'Al Hidd Control',
  schoolName: 'مدرسة الحد الثانوية للبنات',
  schoolNameEn: 'Al Hidd Secondary Girls School',
  committeeName: 'لجنة التصحيح المركزي',
  committeeNameEn: 'Central Marking Committee',
  ministryName: 'وزارة التربية والتعليم',
  ministryNameEn: 'Ministry of Education',
  ministryLogo: null,
  schoolLogo: null,
  welcomeMessage: 'أهلاً وسهلاً بكم',
  welcomeMessageEn: 'Welcome',
  language: 'ar',
  theme: 'light',
  autoBackupHours: 12,
  backupKeep: 30,
  sound: true,
  successResetSec: 4,
  adminIdleMin: 0,
  adminSessionHours: 0, // max time an admin stays logged in before signing in again (0 = until logout)
  principalName: 'هيفاء محمد بوحمود القحطاني',
  principalTitle: 'رئيسة مركز الحد الثانوية للبنات للتصحيح المركزي',
  principalNameEn: 'Haifa Mohammed Buhmood Al-Qahtani',
  principalTitleEn: 'Head of Al Hidd Secondary Girls School Central Marking Centre',
  reportHeader: null,
  minActionGapSec: 60,
  showDuration: true,
};

class AppError extends Error {
  constructor(code, data = {}) {
    super(code);
    this.code = code;
    this.data = data;
  }
}

const json = (v, fb) => {
  if (v == null || v === '') return fb;
  try { return JSON.parse(v); } catch (_) { return fb; }
};

/** Convert Arabic-Indic / Persian digits to ASCII and strip whitespace. */
function normalizeDigits(s) {
  return String(s ?? '')
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06F0))
    .replace(/\s+/g, '')
    .trim();
}
const clean = (s) => {
  if (s == null) return null;
  const v = String(s).trim();
  return v === '' ? null : v;
};

class Rasd {
  constructor(store, { clock } = {}) {
    this.s = store;
    this.clock = clock || (() => new Date());
  }

  now() { return T.fmtDateTime(this.clock()); }
  today() { return T.fmtDate(this.clock()); }

  /* ───────────────────────────── settings ───────────────────────────── */
  getSettings() {
    const out = { ...DEFAULT_SETTINGS };
    for (const r of this.s.all('SELECT key, value FROM settings')) out[r.key] = json(r.value, null);
    return out;
  }

  /** Public subset safe to show on the kiosk (no admin data). */
  getPublicSettings() {
    const s = this.getSettings();
    const keys = ['systemName', 'systemNameEn', 'schoolName', 'schoolNameEn', 'committeeName', 'committeeNameEn',
      'ministryName', 'ministryNameEn', 'ministryLogo', 'schoolLogo', 'welcomeMessage', 'welcomeMessageEn',
      'language', 'theme', 'sound', 'successResetSec', 'showDuration'];
    const out = { idLength: ID_LENGTH };
    keys.forEach((k) => { out[k] = s[k]; });
    out.hasAdmins = this.hasAdmins();
    const c = this.currentCycle();
    out.currentCycle = c ? { id: c.id, name: c.name, start_time: c.start_time, end_time: c.end_time } : null;
    return out;
  }

  setSettings(patch, actor) {
    const before = this.getSettings();
    const allowed = Object.keys(DEFAULT_SETTINGS);
    const changed = {};
    this.s.transaction(() => {
      for (const [k, v] of Object.entries(patch || {})) {
        if (!allowed.includes(k)) continue;
        if (JSON.stringify(before[k]) === JSON.stringify(v)) continue;
        this.s.run('INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)', [k, JSON.stringify(v)]);
        changed[k] = v;
      }
      if (actor && Object.keys(changed).length) {
        const b = {}; const a = {};
        for (const k of Object.keys(changed)) {
          const isLogo = k.endsWith('Logo');
          b[k] = isLogo ? (before[k] ? '[image]' : null) : before[k];
          a[k] = isLogo ? (changed[k] ? '[image]' : null) : changed[k];
        }
        this.audit(actor, 'settings.update', 'settings', null, b, a, null);
      }
    });
    return this.getSettings();
  }

  /* ───────────────────────────── admins ───────────────────────────── */
  hasAdmins() {
    return !!this.s.get('SELECT 1 AS x FROM admins LIMIT 1');
  }

  listAdmins() {
    return this.s.all('SELECT id, username, full_name, role, active, created_at, last_login FROM admins ORDER BY id');
  }

  createAdmin({ username, full_name, password, role }, actor) {
    username = clean(username); full_name = clean(full_name);
    role = role === 'limited' ? 'limited' : 'full';
    if (!username || !full_name) throw new AppError('REQUIRED_FIELDS');
    if (!password || String(password).length < 6) throw new AppError('WEAK_PASSWORD');
    if (this.s.get('SELECT 1 FROM admins WHERE username = ?', [username])) throw new AppError('USERNAME_EXISTS');
    const { lastId } = this.s.run(
      'INSERT INTO admins(username, full_name, password_hash, role, created_at) VALUES(?,?,?,?,?)',
      [username, full_name, hashPassword(password), role, this.now()],
    );
    this.audit(actor || { id: lastId, full_name }, 'admin.create', 'admin', lastId, null, { username, full_name, role }, null);
    return { id: lastId, username, full_name, role };
  }

  updateAdmin(id, { full_name, active, password, role }, actor) {
    const before = this.s.get('SELECT id, username, full_name, role, active FROM admins WHERE id = ?', [id]);
    if (!before) throw new AppError('NOT_FOUND');
    if (role != null) role = role === 'limited' ? 'limited' : 'full';
    // at least one active full-access account must always remain
    if (active === false || active === 0 || role === 'limited') {
      const others = this.s.get("SELECT COUNT(*) AS n FROM admins WHERE active = 1 AND role = 'full' AND id <> ?", [id]).n;
      if (!others) throw new AppError('LAST_ADMIN');
    }
    this.s.transaction(() => {
      if (full_name != null) this.s.run('UPDATE admins SET full_name = ? WHERE id = ?', [clean(full_name) || before.full_name, id]);
      if (active != null) this.s.run('UPDATE admins SET active = ? WHERE id = ?', [active ? 1 : 0, id]);
      if (role != null) this.s.run('UPDATE admins SET role = ? WHERE id = ?', [role, id]);
      if (password) {
        if (String(password).length < 6) throw new AppError('WEAK_PASSWORD');
        this.s.run('UPDATE admins SET password_hash = ? WHERE id = ?', [hashPassword(password), id]);
      }
      const after = this.s.get('SELECT id, username, full_name, role, active FROM admins WHERE id = ?', [id]);
      this.audit(actor, password ? 'admin.password' : 'admin.update', 'admin', id, before, after, null);
    });
    return true;
  }

  login(username, password) {
    const a = this.s.get('SELECT * FROM admins WHERE username = ? AND active = 1', [clean(username) || '']);
    if (!a || !verifyPassword(password, a.password_hash)) throw new AppError('INVALID_LOGIN');
    this.s.run('UPDATE admins SET last_login = ? WHERE id = ?', [this.now(), a.id]);
    this.audit({ id: a.id, full_name: a.full_name }, 'admin.login', 'admin', a.id, null, null, null);
    return { id: a.id, username: a.username, full_name: a.full_name, role: a.role || 'full' };
  }

  verifyAdminPassword(id, password) {
    const a = this.s.get('SELECT password_hash FROM admins WHERE id = ? AND active = 1', [id]);
    return !!a && verifyPassword(password, a.password_hash);
  }

  /** Verify any active admin's password (used to exit kiosk mode). */
  verifyAnyAdmin(username, password) {
    try { this.login(username, password); return true; } catch (_) { return false; }
  }

  changeOwnPassword(actor, oldPassword, newPassword) {
    if (!this.verifyAdminPassword(actor.id, oldPassword)) throw new AppError('WRONG_PASSWORD');
    return this.updateAdmin(actor.id, { password: newPassword }, actor);
  }

  /* ───────────────────────────── sessions ───────────────────────────── */
  createSession(adminId) {
    const token = require('crypto').randomBytes(24).toString('hex');
    const ts = this.now();
    this.s.run('INSERT INTO sessions(token, admin_id, created_at, last_at) VALUES(?,?,?,?)', [token, adminId, ts, ts]);
    return token;
  }

  /** Returns the admin for a session token, or throws AUTH_REQUIRED / SESSION_EXPIRED. */
  sessionAdmin(token) {
    if (!token) throw new AppError('AUTH_REQUIRED');
    const row = this.s.get(`SELECT s.token, s.created_at, s.last_at, a.id, a.username, a.full_name, a.role FROM sessions s
      JOIN admins a ON a.id = s.admin_id WHERE s.token = ? AND a.active = 1`, [String(token)]);
    if (!row) throw new AppError('AUTH_REQUIRED');
    const idle = Number(this.getSettings().adminIdleMin) || 0;
    const now = this.clock();
    const last = T.parseDateTime(row.last_at);
    const maxH = Number(this.getSettings().adminSessionHours) || 0;
    const created = T.parseDateTime(row.created_at || row.last_at);
    if ((idle > 0 && now - last > idle * 60000) || (maxH > 0 && now - created > maxH * 3600000)) {
      this.s.run('DELETE FROM sessions WHERE token = ?', [row.token]);
      throw new AppError('SESSION_EXPIRED');
    }
    if (now - last > 60000) this.s.run('UPDATE sessions SET last_at = ? WHERE token = ?', [this.now(), row.token]);
    return { id: row.id, username: row.username, full_name: row.full_name, role: row.role || 'full' };
  }

  /** Restarts the login-duration clock of one session (used when the admin changes the duration). */
  renewSession(token) {
    if (token) this.s.run('UPDATE sessions SET created_at = ?, last_at = ? WHERE token = ?', [this.now(), this.now(), String(token)]);
  }

  endSession(token) {
    if (token) this.s.run('DELETE FROM sessions WHERE token = ?', [String(token)]);
  }

  /** Deletes every entered record (teachers, attendance, cycles, logs). Admin accounts and settings are kept. */
  wipeAll(actor, password) {
    if (!this.verifyAdminPassword(actor.id, password)) throw new AppError('WRONG_PASSWORD');
    this.s.transaction(() => {
      // working hours & work period are settings, so they are kept
      for (const tbl of ['attendance', 'absences', 'late_reasons', 'cycle_teachers', 'kiosk_events', 'teachers', 'audit_log']) this.s.run(`DELETE FROM ${tbl}`);
      this.s.run("DELETE FROM sqlite_sequence WHERE name IN ('attendance','absences','late_reasons','kiosk_events','teachers','audit_log')");
      this.audit(actor, 'system.wipe', 'system', null, null, null, null);
    });
    return true;
  }

  /* ───────────────────────────── audit ───────────────────────────── */
  audit(actor, action, entity, entityId, before, after, reason) {
    this.s.run(
      `INSERT INTO audit_log(admin_id, admin_name, action, entity, entity_id, before_data, after_data, reason, created_at)
       VALUES(?,?,?,?,?,?,?,?,?)`,
      [actor ? actor.id : null, actor ? actor.full_name : null, action, entity || null, entityId ?? null,
        before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after),
        clean(reason), this.now()],
    );
  }

  listAudit({ from, to, q, action, limit = 500 } = {}) {
    const where = []; const p = [];
    if (from) { where.push('substr(created_at,1,10) >= ?'); p.push(from); }
    if (to) { where.push('substr(created_at,1,10) <= ?'); p.push(to); }
    if (action) { where.push('action LIKE ?'); p.push(`${action}%`); }
    if (q) {
      where.push('(admin_name LIKE ? OR reason LIKE ? OR before_data LIKE ? OR after_data LIKE ? OR action LIKE ?)');
      for (let i = 0; i < 5; i++) p.push(`%${q}%`);
    }
    p.push(Math.min(Number(limit) || 500, 5000));
    return this.s.all(
      `SELECT * FROM audit_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC LIMIT ?`, p,
    ).map((r) => ({ ...r, before_data: json(r.before_data, null), after_data: json(r.after_data, null) }));
  }

  /* ───────────────────────────── cycles ───────────────────────────── */
  _cycleRow(r) {
    if (!r) return null;
    return {
      ...r,
      work_days: json(r.work_days, [0, 1, 2, 3, 4]),
      holidays: json(r.holidays, []),
      subjects: json(r.subjects, []),
      groups_list: json(r.groups_list, []),
      is_current: !!r.is_current,
    };
  }

  listCycles() {
    return this.s.all(`
      SELECT c.*,
        (SELECT COUNT(*) FROM cycle_teachers ct WHERE ct.cycle_id = c.id) AS participants,
        (SELECT COUNT(*) FROM attendance a WHERE a.cycle_id = c.id AND a.deleted = 0) AS records
      FROM cycles c ORDER BY c.is_current DESC, c.start_date DESC, c.id DESC`).map((r) => this._cycleRow(r));
  }

  getCycle(id) { return this._cycleRow(this.s.get('SELECT * FROM cycles WHERE id = ?', [id])); }

  currentCycle() {
    return this._cycleRow(this.s.get("SELECT * FROM cycles WHERE is_current = 1 AND status = 'active' LIMIT 1"));
  }

  /* ───────── working hours & work period (one internal record, edited from Settings) ───────── */
  /** The current work settings. Creates a default record the first time. */
  getWork() {
    let c = this.currentCycle();
    if (!c) {
      const start = T.today();
      const id = this.createCycle({
        name: 'فترة العمل', start_date: start, end_date: T.addDays(start, 365), work_days: [0, 1, 2, 3, 4],
        start_time: '07:00', end_time: '14:00', late_grace: 10, early_grace: 10, daily_minutes: 420, overtime_after: 450,
        include_all_teachers: true, make_current: true,
      }, null);
      c = (id && id.id && this.getCycle(id.id)) || this.currentCycle();
    }
    return c;
  }

  setWork(data, actor) {
    const cur = this.getWork();
    const keys = ['start_date', 'end_date', 'work_days', 'holidays', 'start_time', 'end_time', 'late_grace', 'early_grace', 'daily_minutes', 'overtime_after'];
    const patch = {};
    for (const k of keys) if (k in (data || {})) patch[k] = data[k];
    this.updateCycle(cur.id, patch, actor);
    // every active teacher takes part in the work period
    this.s.run(`INSERT OR IGNORE INTO cycle_teachers(cycle_id, teacher_id, added_at) SELECT ?, id, ? FROM teachers WHERE active = 1`, [cur.id, this.now()]);
    return this.getCycle(cur.id);
  }

  _validateCycle(d) {
    const name = clean(d.name);
    if (!name || !d.start_date || !d.end_date) throw new AppError('REQUIRED_FIELDS');
    if (d.start_date > d.end_date) throw new AppError('INVALID_DATE_RANGE');
    const st = d.start_time || '07:00'; const et = d.end_time || '14:00';
    if (T.hmToMin(st) >= T.hmToMin(et)) throw new AppError('INVALID_TIME_RANGE');
    const arr = (v) => (Array.isArray(v) ? v : []);
    return {
      name,
      academic_year: clean(d.academic_year),
      semester: clean(d.semester),
      start_date: d.start_date,
      end_date: d.end_date,
      work_days: JSON.stringify(arr(d.work_days).map(Number).filter((x) => x >= 0 && x <= 6)),
      holidays: JSON.stringify(arr(d.holidays).filter(Boolean).sort()),
      start_time: st,
      end_time: et,
      late_grace: Math.max(0, Number(d.late_grace ?? 10) || 0),
      early_grace: Math.max(0, Number(d.early_grace ?? 10) || 0),
      subjects: JSON.stringify(arr(d.subjects).map(clean).filter(Boolean)),
      groups_list: JSON.stringify(arr(d.groups_list).map(clean).filter(Boolean)),
      notes: clean(d.notes),
      daily_minutes: Math.max(1, Math.round(Number(d.daily_minutes ?? 420) || 420)),
      overtime_after: Math.max(1, Math.round(Number(d.overtime_after ?? 450) || 450)),
    };
  }

  createCycle(data, actor) {
    const v = this._validateCycle(data);
    return this.s.transaction(() => {
      const { lastId } = this.s.run(
        `INSERT INTO cycles(name, academic_year, semester, start_date, end_date, work_days, holidays, start_time, end_time,
          late_grace, early_grace, subjects, groups_list, notes, daily_minutes, overtime_after, status, is_current, created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'active', 0, ?)`,
        [v.name, v.academic_year, v.semester, v.start_date, v.end_date, v.work_days, v.holidays, v.start_time,
          v.end_time, v.late_grace, v.early_grace, v.subjects, v.groups_list, v.notes, v.daily_minutes, v.overtime_after, this.now()],
      );
      if (data.make_current || !this.currentCycle()) this.setCurrentCycle(lastId, null);
      if (data.include_all_teachers) {
        this.s.run(`INSERT OR IGNORE INTO cycle_teachers(cycle_id, teacher_id, added_at)
                    SELECT ?, id, ? FROM teachers WHERE active = 1`, [lastId, this.now()]);
      }
      this.audit(actor, 'cycle.create', 'cycle', lastId, null, this.getCycle(lastId), null);
      return this.getCycle(lastId);
    });
  }

  updateCycle(id, data, actor) {
    const before = this.getCycle(id);
    if (!before) throw new AppError('NOT_FOUND');
    const v = this._validateCycle({ ...before, ...data });
    this.s.transaction(() => {
      this.s.run(
        `UPDATE cycles SET name=?, academic_year=?, semester=?, start_date=?, end_date=?, work_days=?, holidays=?,
          start_time=?, end_time=?, late_grace=?, early_grace=?, subjects=?, groups_list=?, notes=?, daily_minutes=?, overtime_after=? WHERE id=?`,
        [v.name, v.academic_year, v.semester, v.start_date, v.end_date, v.work_days, v.holidays, v.start_time,
          v.end_time, v.late_grace, v.early_grace, v.subjects, v.groups_list, v.notes, v.daily_minutes, v.overtime_after, id],
      );
      this.audit(actor, 'cycle.update', 'cycle', id, before, this.getCycle(id), data.reason);
    });
    return this.getCycle(id);
  }

  setCurrentCycle(id, actor) {
    const c = this.getCycle(id);
    if (!c) throw new AppError('NOT_FOUND');
    if (c.status !== 'active') throw new AppError('CYCLE_ARCHIVED');
    this.s.transaction(() => {
      this.s.run('UPDATE cycles SET is_current = 0');
      this.s.run('UPDATE cycles SET is_current = 1 WHERE id = ?', [id]);
      if (actor) this.audit(actor, 'cycle.set_current', 'cycle', id, null, { name: c.name }, null);
    });
    return true;
  }

  archiveCycle(id, archived, actor) {
    const c = this.getCycle(id);
    if (!c) throw new AppError('NOT_FOUND');
    this.s.transaction(() => {
      this.s.run('UPDATE cycles SET status = ?, is_current = CASE WHEN ? THEN 0 ELSE is_current END WHERE id = ?',
        [archived ? 'archived' : 'active', archived ? 1 : 0, id]);
      this.audit(actor, archived ? 'cycle.archive' : 'cycle.restore', 'cycle', id, { status: c.status },
        { status: archived ? 'archived' : 'active' }, null);
    });
    return this.getCycle(id);
  }

  deleteCycle(id, reason, actor) {
    const c = this.getCycle(id);
    if (!c) throw new AppError('NOT_FOUND');
    const n = this.s.get('SELECT COUNT(*) AS n FROM attendance WHERE cycle_id = ?', [id]).n;
    if (n > 0) throw new AppError('CYCLE_HAS_RECORDS');
    this.s.transaction(() => {
      this.s.run('DELETE FROM cycle_teachers WHERE cycle_id = ?', [id]);
      this.s.run('DELETE FROM cycles WHERE id = ?', [id]);
      this.audit(actor, 'cycle.delete', 'cycle', id, c, null, reason);
    });
    return true;
  }

  cycleParticipantIds(cycleId) {
    return this.s.all('SELECT teacher_id FROM cycle_teachers WHERE cycle_id = ?', [cycleId]).map((r) => r.teacher_id);
  }

  setParticipants(cycleId, teacherIds, actor) {
    const c = this.getCycle(cycleId);
    if (!c) throw new AppError('NOT_FOUND');
    const before = this.cycleParticipantIds(cycleId);
    const next = [...new Set((teacherIds || []).map(Number))];
    this.s.transaction(() => {
      const keep = new Set(next);
      for (const id of before) if (!keep.has(id)) this.s.run('DELETE FROM cycle_teachers WHERE cycle_id=? AND teacher_id=?', [cycleId, id]);
      for (const id of next) this.s.run('INSERT OR IGNORE INTO cycle_teachers(cycle_id, teacher_id, added_at) VALUES(?,?,?)', [cycleId, id, this.now()]);
      this.audit(actor, 'cycle.participants', 'cycle', cycleId, { count: before.length }, { count: next.length }, null);
    });
    return next.length;
  }

  _enroll(cycleId, teacherId) {
    this.s.run('INSERT OR IGNORE INTO cycle_teachers(cycle_id, teacher_id, added_at) VALUES(?,?,?)', [cycleId, teacherId, this.now()]);
  }

  /* ───────────────────────────── teachers ───────────────────────────── */
  validatePersonalNo(raw) {
    const no = normalizeDigits(raw);
    if (!no) throw new AppError('ID_REQUIRED');
    if (!/^\d+$/.test(no) || no.length !== ID_LENGTH) throw new AppError('INVALID_ID', { len: ID_LENGTH });
    return no;
  }

  listTeachers({ q, active, cycleId } = {}) {
    const where = []; const p = [];
    if (q) {
      where.push('(t.name LIKE ? OR t.personal_no LIKE ? OR t.school LIKE ? OR t.subject LIKE ? OR t.group_name LIKE ?)');
      const qq = `%${normalizeDigits(q) && /^\d+$/.test(normalizeDigits(q)) ? normalizeDigits(q) : String(q).trim()}%`;
      for (let i = 0; i < 5; i++) p.push(qq);
    }
    if (active === true || active === false) { where.push('t.active = ?'); p.push(active ? 1 : 0); }
    const cid = cycleId || (this.currentCycle() || {}).id || 0;
    return this.s.all(`
      SELECT t.*, EXISTS(SELECT 1 FROM cycle_teachers ct WHERE ct.cycle_id = ${Number(cid)} AND ct.teacher_id = t.id) AS in_cycle,
        (SELECT COUNT(*) FROM attendance a WHERE a.teacher_id = t.id AND a.deleted = 0) AS records
      FROM teachers t ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY t.name COLLATE NOCASE`, p);
  }

  getTeacher(id) { return this.s.get('SELECT * FROM teachers WHERE id = ?', [id]); }

  findTeacherByNo(no) { return this.s.get('SELECT * FROM teachers WHERE personal_no = ?', [no]); }

  _teacherData(d) {
    const name = clean(d.name);
    if (!name) throw new AppError('NAME_REQUIRED');
    return {
      personal_no: this.validatePersonalNo(d.personal_no),
      name,
      school: clean(d.school),
      subject: clean(d.subject),
      group_name: clean(d.group_name),
      phone: clean(normalizeDigits(d.phone) || null),
      notes: clean(d.notes),
    };
  }

  createTeacher(data, actor, { addToCurrent = true } = {}) {
    const v = this._teacherData(data);
    if (this.findTeacherByNo(v.personal_no)) throw new AppError('DUPLICATE_ID', { personal_no: v.personal_no });
    return this.s.transaction(() => {
      const ts = this.now();
      const { lastId } = this.s.run(
        `INSERT INTO teachers(personal_no, name, school, subject, group_name, phone, notes, active, created_at, updated_at)
         VALUES(?,?,?,?,?,?,?,1,?,?)`,
        [v.personal_no, v.name, v.school, v.subject, v.group_name, v.phone, v.notes, ts, ts],
      );
      const cur = this.currentCycle();
      if (addToCurrent && cur) this._enroll(cur.id, lastId);
      this.audit(actor, 'teacher.create', 'teacher', lastId, null, v, null);
      return this.getTeacher(lastId);
    });
  }

  updateTeacher(id, data, actor) {
    const before = this.getTeacher(id);
    if (!before) throw new AppError('NOT_FOUND');
    const v = this._teacherData({ ...before, ...data });
    const dup = this.findTeacherByNo(v.personal_no);
    if (dup && dup.id !== Number(id)) throw new AppError('DUPLICATE_ID', { personal_no: v.personal_no });
    this.s.transaction(() => {
      this.s.run(
        `UPDATE teachers SET personal_no=?, name=?, school=?, subject=?, group_name=?, phone=?, notes=?, updated_at=? WHERE id=?`,
        [v.personal_no, v.name, v.school, v.subject, v.group_name, v.phone, v.notes, this.now(), id],
      );
      {
        const cur = this.currentCycle();
        if (cur && data.in_cycle == null) this._enroll(cur.id, id);
        else if (cur) {
          if (data.in_cycle) this._enroll(cur.id, id);
          else this.s.run('DELETE FROM cycle_teachers WHERE cycle_id=? AND teacher_id=?', [cur.id, id]);
        }
      }
      this.audit(actor, 'teacher.update', 'teacher', id, before, this.getTeacher(id), data.reason);
    });
    return this.getTeacher(id);
  }

  setTeacherActive(id, active, reason, actor) {
    const before = this.getTeacher(id);
    if (!before) throw new AppError('NOT_FOUND');
    this.s.transaction(() => {
      this.s.run('UPDATE teachers SET active = ?, updated_at = ? WHERE id = ?', [active ? 1 : 0, this.now(), id]);
      this.audit(actor, active ? 'teacher.enable' : 'teacher.disable', 'teacher', id,
        { active: before.active }, { active: active ? 1 : 0 }, reason);
    });
    return this.getTeacher(id);
  }

  deleteTeacher(id, reason, actor) {
    const before = this.getTeacher(id);
    if (!before) throw new AppError('NOT_FOUND');
    const n = this.s.get('SELECT COUNT(*) AS n FROM attendance WHERE teacher_id = ?', [id]).n;
    // a full admin may delete a teacher together with all her records; others only a teacher without records
    if (n > 0 && !(actor && actor.role !== 'limited')) throw new AppError('TEACHER_HAS_RECORDS', { count: n });
    this.s.transaction(() => {
      this.s.run('DELETE FROM attendance WHERE teacher_id = ?', [id]);
      this.s.run('DELETE FROM absences WHERE teacher_id = ?', [id]);
      this.s.run('DELETE FROM late_reasons WHERE teacher_id = ?', [id]);
      this.s.run('DELETE FROM cycle_teachers WHERE teacher_id = ?', [id]);
      this.s.run('DELETE FROM teachers WHERE id = ?', [id]);
      this.audit(actor, 'teacher.delete', 'teacher', id, { ...before, attendance_records: n }, null, reason);
    });
    return true;
  }

  /** Analyse rows coming from an Excel file before importing. */
  previewImport(rows) {
    const st = this.getSettings();
    const seen = new Map();
    const result = rows.map((r, i) => {
      const row = {
        line: r.line || i + 2,
        personal_no: normalizeDigits(r.personal_no),
        name: clean(r.name),
        school: clean(r.school),
        subject: clean(r.subject),
        group_name: clean(r.group_name),
        phone: clean(normalizeDigits(r.phone) || null),
      };
      let status = 'new';
      let existing = null;
      if (!row.personal_no && !row.name) status = 'empty';
      else if (!row.name) status = 'missing_name';
      else if (!row.personal_no) status = 'missing_id';
      else if (!/^\d+$/.test(row.personal_no) || row.personal_no.length !== ID_LENGTH) status = 'invalid_id';
      else if (seen.has(row.personal_no)) status = 'duplicate_in_file';
      else {
        existing = this.findTeacherByNo(row.personal_no);
        if (existing) status = 'exists';
      }
      if (row.personal_no && status !== 'duplicate_in_file') seen.set(row.personal_no, row.line);
      return { ...row, status, duplicateOf: status === 'duplicate_in_file' ? seen.get(row.personal_no) : null,
        existing: existing ? { id: existing.id, name: existing.name } : null };
    }).filter((r) => r.status !== 'empty');
    const count = (s) => result.filter((r) => r.status === s).length;
    return {
      rows: result,
      summary: {
        total: result.length, new: count('new'), exists: count('exists'),
        duplicate_in_file: count('duplicate_in_file'),
        invalid: count('invalid_id') + count('missing_name') + count('missing_id'),
      },
    };
  }

  /** mode: 'skip' (keep existing as they are) | 'update' (overwrite existing data) */
  commitImport(rows, { mode = 'skip', addToCurrent = true } = {}, actor) {
    const { rows: analysed } = this.previewImport(rows);
    const cur = this.currentCycle();
    let added = 0; let updated = 0; let skipped = 0;
    this.s.transaction(() => {
      const ts = this.now();
      for (const r of analysed) {
        if (r.status === 'new') {
          const { lastId } = this.s.run(
            `INSERT INTO teachers(personal_no, name, school, subject, group_name, phone, active, created_at, updated_at)
             VALUES(?,?,?,?,?,?,1,?,?)`, [r.personal_no, r.name, r.school, r.subject, r.group_name, r.phone, ts, ts]);
          if (addToCurrent && cur) this._enroll(cur.id, lastId);
          added++;
        } else if (r.status === 'exists') {
          if (mode === 'update') {
            this.s.run(`UPDATE teachers SET name=?, school=COALESCE(?, school), subject=COALESCE(?, subject),
              group_name=COALESCE(?, group_name), phone=COALESCE(?, phone), updated_at=? WHERE id=?`,
            [r.name, r.school, r.subject, r.group_name, r.phone, ts, r.existing.id]);
            updated++;
          } else skipped++;
          if (addToCurrent && cur) this._enroll(cur.id, r.existing.id);
        } else skipped++;
      }
      this.audit(actor, 'teacher.import', 'teacher', null, null, { added, updated, skipped, mode }, null);
    });
    return { added, updated, skipped };
  }

  /* ───────────────────────────── attendance core ───────────────────────────── */
  /** Records left open from a previous day become "incomplete" (forgotten check-out). */
  markStaleIncomplete() {
    const r = this.s.run("UPDATE attendance SET status = 'incomplete', updated_at = ? WHERE status = 'open' AND date < ? AND deleted = 0",
      [this.now(), this.today()]);
    return r.changes;
  }

  _openRecord(teacherId) {
    return this.s.get("SELECT * FROM attendance WHERE teacher_id = ? AND status = 'open' AND deleted = 0 ORDER BY check_in DESC LIMIT 1", [teacherId]);
  }

  _dayClosedMinutes(teacherId, date) {
    return this.s.all("SELECT check_in, check_out FROM attendance WHERE teacher_id=? AND date=? AND status='closed' AND deleted=0",
      [teacherId, date]).reduce((s, r) => s + T.diffMinutes(r.check_in, r.check_out), 0);
  }

  _logKiosk(type, no, teacherId, message) {
    this.s.run('INSERT INTO kiosk_events(type, personal_no, teacher_id, message, created_at) VALUES(?,?,?,?,?)',
      [type, no || null, teacherId || null, message || null, this.now()]);
  }

  _resolveTeacher(raw) {
    const no = this.validatePersonalNo(raw);
    const t = this.findTeacherByNo(no);
    if (!t) { this._logKiosk('not_found', no, null, null); throw new AppError('ID_NOT_FOUND'); }
    if (!t.active) { this._logKiosk('inactive', no, t.id, null); throw new AppError('TEACHER_INACTIVE', { name: t.name }); }
    return t;
  }

  /** Minutes late if this teacher checked in right now (first check-in of a working day after start + grace), else 0. */
  _lateIfNow(teacherId, cycle) {
    if (!cycle) return 0;
    const today = this.today();
    if (!cycle.work_days.includes(T.weekday(today)) || (cycle.holidays || []).includes(today)) return 0;
    if (this.s.get('SELECT 1 AS x FROM attendance WHERE teacher_id=? AND date=? AND deleted=0', [teacherId, today])) return 0;
    const m = T.minuteOfDay(this.now()) - T.hmToMin(cycle.start_time);
    return m > cycle.late_grace ? m : 0;
  }

  /** Minutes left until the end of the working day if this check-out happened now, else 0. */
  _earlyIfNow(cycle) {
    if (!cycle) return 0;
    const today = this.today();
    if (!cycle.work_days.includes(T.weekday(today)) || (cycle.holidays || []).includes(today)) return 0;
    const left = T.hmToMin(cycle.end_time) - T.minuteOfDay(this.now());
    return left > 0 ? left : 0;
  }

  kioskLookup(raw) {
    this.markStaleIncomplete();
    const t = this._resolveTeacher(raw);
    const open = this._openRecord(t.id);
    const today = this.today();
    const cyc = this.currentCycle();
    const lateMinutes = open ? 0 : this._lateIfNow(t.id, cyc);
    const earlyMinutes = open ? this._earlyIfNow(cyc) : 0;
    const incomplete = this.s.get("SELECT COUNT(*) AS n FROM attendance WHERE teacher_id=? AND status='incomplete' AND deleted=0", [t.id]).n;
    return {
      name: t.name,
      subject: t.subject,
      isIn: !!open,
      since: open ? open.check_in : null,
      todayMinutes: this._dayClosedMinutes(t.id, today),
      pendingIncomplete: incomplete,
      lateMinutes,
      earlyMinutes,
    };
  }

  checkIn(raw, { lateReason, lateNotes } = {}) {
    this.markStaleIncomplete();
    const cycle = this.currentCycle();
    if (!cycle) throw new AppError('NO_ACTIVE_CYCLE');
    const t = this._resolveTeacher(raw);
    const st = this.getSettings();
    const open = this._openRecord(t.id);
    if (open) {
      this._logKiosk('duplicate_checkin', t.personal_no, t.id, open.check_in);
      throw new AppError('ALREADY_CHECKED_IN', { name: t.name, since: open.check_in });
    }
    const now = this.now();
    const today = this.today();
    const last = this.s.get("SELECT check_out FROM attendance WHERE teacher_id=? AND date=? AND deleted=0 AND check_out IS NOT NULL ORDER BY check_out DESC LIMIT 1", [t.id, today]);
    if (last && (T.parseDateTime(now) - T.parseDateTime(last.check_out)) / 1000 < st.minActionGapSec) {
      throw new AppError('TOO_SOON', { name: t.name });
    }
    const isFirst = !this.s.get('SELECT 1 FROM attendance WHERE teacher_id=? AND date=? AND deleted=0', [t.id, today]);
    return this.s.transaction(() => {
      const { lastId } = this.s.run(
        `INSERT INTO attendance(cycle_id, teacher_id, date, check_in, status, source, created_at, updated_at)
         VALUES(?,?,?,?, 'open', 'kiosk', ?, ?)`, [cycle.id, t.id, today, now, now, now]);
      this._enroll(cycle.id, t.id);
      let lateMinutes = 0;
      if (isFirst && cycle.work_days.includes(T.weekday(today)) && !(cycle.holidays || []).includes(today)) {
        const m = T.minuteOfDay(now) - T.hmToMin(cycle.start_time);
        if (m > cycle.late_grace) lateMinutes = m;
      }
      const why = clean(lateReason);
      if (lateMinutes && why) {
        this.s.run(`INSERT INTO late_reasons(teacher_id, date, reason, notes, created_by, updated_at) VALUES(?,?,?,?,?,?)
          ON CONFLICT(teacher_id, date) DO UPDATE SET reason = excluded.reason, notes = excluded.notes, created_by = excluded.created_by, updated_at = excluded.updated_at`,
        [t.id, today, why.slice(0, 100), clean(lateNotes) ? clean(lateNotes).slice(0, 300) : null, 'لوحة التسجيل', now]);
      }
      const pending = this.s.get("SELECT COUNT(*) AS n FROM attendance WHERE teacher_id=? AND status='incomplete' AND deleted=0", [t.id]).n;
      return { id: lastId, name: t.name, time: now, isFirst, lateMinutes, lateReason: lateMinutes ? why : null, pendingIncomplete: pending };
    });
  }

  checkOut(raw, { earlyReason, earlyNotes } = {}) {
    this.markStaleIncomplete();
    const t = this._resolveTeacher(raw);
    const st = this.getSettings();
    const open = this._openRecord(t.id);
    if (!open) {
      const pending = this.s.get("SELECT COUNT(*) AS n FROM attendance WHERE teacher_id=? AND status='incomplete' AND deleted=0", [t.id]).n;
      this._logKiosk('checkout_without_checkin', t.personal_no, t.id, null);
      throw new AppError('NOT_CHECKED_IN', { name: t.name, pendingIncomplete: pending });
    }
    const now = this.now();
    if ((T.parseDateTime(now) - T.parseDateTime(open.check_in)) / 1000 < st.minActionGapSec) {
      throw new AppError('TOO_SOON', { name: t.name, since: open.check_in });
    }
    const earlyMinutes = open.date === this.today() ? this._earlyIfNow(this.getCycle(open.cycle_id)) : 0;
    const why = earlyMinutes ? clean(earlyReason) : null;
    this.s.run("UPDATE attendance SET check_out = ?, status = 'closed', early_reason = ?, early_notes = ?, updated_at = ? WHERE id = ?",
      [now, why ? why.slice(0, 100) : null, why && clean(earlyNotes) ? clean(earlyNotes).slice(0, 300) : null, now, open.id]);
    const sessionMinutes = T.diffMinutes(open.check_in, now);
    return {
      id: open.id, name: t.name, checkIn: open.check_in, time: now, sessionMinutes, earlyMinutes, earlyReason: why,
      dayMinutes: this._dayClosedMinutes(t.id, open.date),
    };
  }

  /* ───────────────────────────── attendance admin ───────────────────────────── */
  listAttendance({ cycleId, from, to, teacherId, status, q, source, includeDeleted = false, limit = 5000 } = {}) {
    const where = []; const p = [];
    if (!includeDeleted) where.push('a.deleted = 0');
    if (cycleId) { where.push('a.cycle_id = ?'); p.push(cycleId); }
    if (from) { where.push('a.date >= ?'); p.push(from); }
    if (to) { where.push('a.date <= ?'); p.push(to); }
    if (teacherId) { where.push('a.teacher_id = ?'); p.push(teacherId); }
    if (status) { where.push('a.status = ?'); p.push(status); }
    if (source) { where.push('a.source = ?'); p.push(source); }
    if (q) { where.push('(t.name LIKE ? OR t.personal_no LIKE ?)'); p.push(`%${q}%`, `%${normalizeDigits(q)}%`); }
    p.push(Math.min(Number(limit) || 5000, 50000));
    return this.s.all(`
      SELECT a.*, t.name, t.personal_no, t.school, t.subject, t.group_name,
        CASE WHEN a.id = (SELECT x.id FROM attendance x WHERE x.teacher_id = a.teacher_id AND x.date = a.date AND x.deleted = 0
          ORDER BY COALESCE(x.check_in, x.check_out), x.id LIMIT 1) THEN lr.reason END AS late_reason,
        CASE WHEN a.id = (SELECT x.id FROM attendance x WHERE x.teacher_id = a.teacher_id AND x.date = a.date AND x.deleted = 0
          ORDER BY COALESCE(x.check_in, x.check_out), x.id LIMIT 1) THEN lr.notes END AS late_notes
      FROM attendance a JOIN teachers t ON t.id = a.teacher_id
      LEFT JOIN late_reasons lr ON lr.teacher_id = a.teacher_id AND lr.date = a.date
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY a.date DESC, COALESCE(a.check_in, a.check_out) DESC LIMIT ?`, p)
      .map((r) => ({ ...r, minutes: r.status === 'closed' ? T.diffMinutes(r.check_in, r.check_out) : null }));
  }

  getRecord(id) { return this.s.get('SELECT * FROM attendance WHERE id = ?', [id]); }

  _validateTimes({ date, check_in, check_out }, teacherId, excludeId) {
    if (!date) throw new AppError('REQUIRED_FIELDS');
    const norm = (v) => {
      if (!v) return null;
      if (/^\d{2}:\d{2}$/.test(v)) return `${date} ${v}:00`;
      if (/^\d{2}:\d{2}:\d{2}$/.test(v)) return `${date} ${v}`;
      const d = T.parseDateTime(v); return d ? T.fmtDateTime(d) : null;
    };
    const ci = norm(check_in); const co = norm(check_out);
    if (!ci && !co) throw new AppError('TIME_REQUIRED');
    if (ci && ci.slice(0, 10) !== date) throw new AppError('INVALID_TIME_RANGE');
    if (ci && co && co <= ci) throw new AppError('INVALID_TIME_RANGE');
    if (ci && co) {
      const others = this.s.all(`SELECT id, check_in, check_out FROM attendance WHERE teacher_id=? AND date=? AND deleted=0 AND id <> ?
        AND check_in IS NOT NULL`, [teacherId, date, excludeId || 0]);
      for (const o of others) {
        const oEnd = o.check_out || '9999';
        if (ci < oEnd && co > o.check_in) throw new AppError('OVERLAPPING_RECORD', { check_in: o.check_in, check_out: o.check_out });
      }
    }
    return { ci, co };
  }

  _statusFor(date, ci, co) {
    if (ci && co) return 'closed';
    if (ci && !co && date === this.today()) return 'open';
    return 'incomplete';
  }

  /* ───────────────────────────── manual absences ───────────────────────────── */
  /** Every active teacher in the work period for one day: whether she came, and whether she was marked absent. */
  absenceDay({ date } = {}) {
    const d = date || this.today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new AppError('INVALID_DATE');
    const cycle = this.currentCycle();
    if (!cycle) return { date: d, rows: [] };
    const teachers = this.s.all(`SELECT t.* FROM teachers t JOIN cycle_teachers ct ON ct.teacher_id = t.id
      WHERE ct.cycle_id = ? AND t.active = 1 ORDER BY t.name`, [cycle.id]);
    const came = new Set(this.s.all('SELECT DISTINCT teacher_id FROM attendance WHERE deleted = 0 AND date = ?', [d]).map((r) => r.teacher_id));
    const abs = new Map(this.s.all('SELECT * FROM absences WHERE cycle_id = ? AND date = ?', [cycle.id, d]).map((a) => [a.teacher_id, a]));
    return {
      date: d,
      rows: teachers.map((t) => {
        const a = abs.get(t.id);
        return { teacher_id: t.id, personal_no: t.personal_no, name: t.name, school: t.school, subject: t.subject, group_name: t.group_name,
          present: came.has(t.id), absent: !!a && !came.has(t.id), notes: a ? a.notes : null, marked_by: a ? a.created_by : null };
      }),
    };
  }

  /** Late arrivals on one day (first check-in after start time + grace) with their recorded reasons. */
  lateDay({ date } = {}) {
    const d = date || this.today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new AppError('INVALID_DATE');
    const ds = this.dailySummary({ from: d, to: d, includeAbsent: false });
    const c = ds.cycle;
    return {
      date: d,
      threshold: c ? (() => { const m = T.hmToMin(c.start_time) + Number(c.late_grace || 0); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; })() : null,
      workday: c ? (c.work_days.includes(T.weekday(d)) && !c.holidays.includes(d)) : false,
      rows: ds.rows.filter((r) => r.late > 0).map((r) => ({
        teacher_id: r.teacher_id, personal_no: r.personal_no, name: r.name, school: r.school, subject: r.subject,
        first_in: r.first_in, late: r.late, reason: r.late_reason, notes: r.late_notes,
        record: (() => { const x = (r.records || []).filter((y) => y.check_in).sort((p, q) => p.check_in.localeCompare(q.check_in))[0]; return x ? { id: x.id, check_in: x.check_in, check_out: x.check_out } : null; })(),
      })).sort((a, b) => String(a.first_in).localeCompare(String(b.first_in))),
    };
  }

  /** Set (or clear with an empty reason) the late reason for one or more teachers on one day. */
  setLateReason({ date, teacher_ids, reason, notes } = {}, actor) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new AppError('INVALID_DATE');
    const why = clean(reason);
    const ids = [...new Set((teacher_ids || []).map(Number).filter(Boolean))];
    let changed = 0;
    this.s.transaction(() => {
      for (const id of ids) {
        const t = this.getTeacher(id);
        if (!t) continue;
        const before = this.s.get('SELECT reason, notes FROM late_reasons WHERE teacher_id = ? AND date = ?', [id, date]);
        if (!why) {
          if (before) { this.s.run('DELETE FROM late_reasons WHERE teacher_id = ? AND date = ?', [id, date]); changed++; this.audit(actor, 'late.reason_clear', 'teacher', id, { teacher: t.name, date, ...before }, null, null); }
          continue;
        }
        this.s.run(`INSERT INTO late_reasons(teacher_id, date, reason, notes, created_by, updated_at) VALUES(?,?,?,?,?,?)
          ON CONFLICT(teacher_id, date) DO UPDATE SET reason = excluded.reason, notes = excluded.notes, created_by = excluded.created_by, updated_at = excluded.updated_at`,
        [id, date, why, clean(notes), actor ? actor.full_name : null, this.now()]);
        changed++;
        this.audit(actor, 'late.reason', 'teacher', id, before ? { teacher: t.name, date, ...before } : null, { teacher: t.name, date, reason: why, notes: clean(notes) }, null);
      }
    });
    return { changed };
  }

  /** Recorded absences in a date range (one row per teacher per day), skipping days she actually came. */
  listAbsences({ from, to } = {}) {
    const where = ['1=1']; const p = [];
    if (from) { where.push('a.date >= ?'); p.push(from); }
    if (to) { where.push('a.date <= ?'); p.push(to); }
    return this.s.all(`SELECT a.id, a.date, a.teacher_id, a.notes, a.created_by, a.created_at, t.name, t.personal_no, t.school, t.subject, t.group_name
      FROM absences a JOIN teachers t ON t.id = a.teacher_id
      WHERE ${where.join(' AND ')} AND NOT EXISTS (SELECT 1 FROM attendance x WHERE x.teacher_id = a.teacher_id AND x.date = a.date AND x.deleted = 0)
      ORDER BY a.date DESC, t.name`, p);
  }

  /** Mark (absent = true) or unmark several teachers as absent on one day. Teachers who came that day are skipped. */
  setAbsence({ date, teacher_ids, absent = true, notes } = {}, actor) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new AppError('INVALID_DATE');
    const cycle = this.currentCycle();
    if (!cycle) throw new AppError('NO_ACTIVE_CYCLE');
    const ids = [...new Set((teacher_ids || []).map(Number).filter(Boolean))];
    let changed = 0; let skipped = 0;
    this.s.transaction(() => {
      for (const id of ids) {
        const t = this.getTeacher(id);
        if (!t) continue;
        if (absent) {
          if (this.s.get('SELECT 1 AS x FROM attendance WHERE deleted = 0 AND teacher_id = ? AND date = ?', [id, date])) { skipped++; continue; }
          const r = this.s.run(`INSERT OR IGNORE INTO absences(cycle_id, teacher_id, date, notes, created_by, created_at) VALUES(?,?,?,?,?,?)`,
            [cycle.id, id, date, clean(notes), actor ? actor.full_name : null, this.now()]);
          if (r.changes) { changed++; this.audit(actor, 'absence.add', 'teacher', id, null, { teacher: t.name, date }, notes); }
        } else {
          const r = this.s.run('DELETE FROM absences WHERE cycle_id = ? AND teacher_id = ? AND date = ?', [cycle.id, id, date]);
          if (r.changes) { changed++; this.audit(actor, 'absence.remove', 'teacher', id, { teacher: t.name, date }, null, notes); }
        }
      }
    });
    return { changed, skipped };
  }

  addRecord({ teacher_id, date, check_in, check_out, notes, cycle_id }, reason, actor) {
    if (!clean(reason)) throw new AppError('REASON_REQUIRED');
    const t = this.getTeacher(teacher_id);
    if (!t) throw new AppError('NOT_FOUND');
    const cycle = cycle_id ? this.getCycle(cycle_id) : this.currentCycle();
    if (!cycle) throw new AppError('NO_ACTIVE_CYCLE');
    const { ci, co } = this._validateTimes({ date, check_in, check_out }, t.id, 0);
    const status = this._statusFor(date, ci, co);
    if (status === 'open' && this._openRecord(t.id)) throw new AppError('ALREADY_CHECKED_IN', { name: t.name });
    return this.s.transaction(() => {
      const ts = this.now();
      const { lastId } = this.s.run(
        `INSERT INTO attendance(cycle_id, teacher_id, date, check_in, check_out, status, source, notes, created_at, updated_at)
         VALUES(?,?,?,?,?,?, 'manual', ?, ?, ?)`, [cycle.id, t.id, date, ci, co, status, clean(notes), ts, ts]);
      this._enroll(cycle.id, t.id);
      const after = this.getRecord(lastId);
      this.audit(actor, 'attendance.add', 'attendance', lastId, null, { ...after, teacher: t.name }, reason);
      return after;
    });
  }

  updateRecord(id, { check_in, check_out, notes, date, early_reason, early_notes }, reason, actor) {
    if (!clean(reason)) throw new AppError('REASON_REQUIRED');
    const before = this.getRecord(id);
    if (!before || before.deleted) throw new AppError('NOT_FOUND');
    const d = date || before.date;
    const { ci, co } = this._validateTimes({
      date: d,
      check_in: check_in !== undefined ? check_in : before.check_in,
      check_out: check_out !== undefined ? check_out : before.check_out,
    }, before.teacher_id, id);
    const status = this._statusFor(d, ci, co);
    const t = this.getTeacher(before.teacher_id);
    this.s.transaction(() => {
      this.s.run(`UPDATE attendance SET date=?, check_in=?, check_out=?, status=?, notes=?, early_reason=?, early_notes=?, source=CASE WHEN source='kiosk' THEN 'edited' ELSE source END, updated_at=? WHERE id=?`,
        [d, ci, co, status, notes !== undefined ? clean(notes) : before.notes,
          early_reason !== undefined ? clean(early_reason) : before.early_reason,
          early_notes !== undefined ? clean(early_notes) : (early_reason !== undefined && !clean(early_reason) ? null : before.early_notes),
          this.now(), id]);
      this.audit(actor, 'attendance.update', 'attendance', id, { ...before, teacher: t && t.name }, { ...this.getRecord(id), teacher: t && t.name }, reason);
    });
    return this.getRecord(id);
  }

  deleteRecord(id, reason, actor) {
    if (!clean(reason)) throw new AppError('REASON_REQUIRED');
    const before = this.getRecord(id);
    if (!before || before.deleted) throw new AppError('NOT_FOUND');
    const t = this.getTeacher(before.teacher_id);
    this.s.transaction(() => {
      this.s.run('UPDATE attendance SET deleted = 1, updated_at = ? WHERE id = ?', [this.now(), id]);
      this.audit(actor, 'attendance.delete', 'attendance', id, { ...before, teacher: t && t.name }, null, reason);
    });
    return true;
  }

  /** Close all open/incomplete records (optionally for a date) at a given time, e.g. the official end time. */
  bulkClose({ ids, time, useCycleEnd = true }, reason, actor) {
    if (!clean(reason)) throw new AppError('REASON_REQUIRED');
    let done = 0; const failed = [];
    this.s.transaction(() => {
      for (const id of ids || []) {
        const r = this.getRecord(id);
        if (!r || r.deleted || !r.check_in || r.check_out) continue;
        const c = this.getCycle(r.cycle_id);
        const hm = useCycleEnd && c ? c.end_time : time;
        let co = `${r.date} ${hm}:00`;
        if (co <= r.check_in) { failed.push(id); continue; }
        try {
          this.updateRecord(id, { check_out: co }, reason, actor);
          done++;
        } catch (e) { failed.push(id); }
      }
    });
    return { done, failed };
  }

  presentNow() {
    this.markStaleIncomplete();
    return this.s.all(`SELECT a.id, a.check_in, a.date, t.id AS teacher_id, t.name, t.personal_no, t.school, t.subject, t.group_name
      FROM attendance a JOIN teachers t ON t.id = a.teacher_id
      WHERE a.status = 'open' AND a.deleted = 0 ORDER BY a.check_in`).map((r) => ({
      ...r, minutes: T.diffMinutes(r.check_in, this.now()),
      dayMinutes: this._dayClosedMinutes(r.teacher_id, r.date),
    }));
  }

  listKioskEvents({ unresolvedOnly = true, limit = 200 } = {}) {
    return this.s.all(`SELECT e.*, t.name FROM kiosk_events e LEFT JOIN teachers t ON t.id = e.teacher_id
      ${unresolvedOnly ? 'WHERE e.resolved = 0' : ''} ORDER BY e.id DESC LIMIT ?`, [limit]);
  }

  resolveKioskEvents(ids) {
    this.s.transaction(() => {
      if (ids === 'all') this.s.run('UPDATE kiosk_events SET resolved = 1');
      else for (const id of ids || []) this.s.run('UPDATE kiosk_events SET resolved = 1 WHERE id = ?', [id]);
    });
    return true;
  }

  /* ───────────────────────────── analytics ───────────────────────────── */
  _matchesFilters(t, f = {}) {
    if (f.teacherId && Number(f.teacherId) !== t.id) return false;
    if (f.school && (t.school || '') !== f.school) return false;
    if (Array.isArray(f.subject)) { if (f.subject.length && !f.subject.includes(t.subject || '')) return false; }
    else if (f.subject && (t.subject || '') !== f.subject) return false;
    if (f.group && (t.group_name || '') !== f.group) return false;
    return true;
  }

  /**
   * Builds one row per teacher per day in the range: days with attendance, and days an admin marked
   * the teacher absent by hand (absences are never assumed). Only closed records count toward worked minutes.
   */
  dailySummary({ cycleId, from, to, filters = {}, includeAbsent = true } = {}) {
    const cycle = cycleId ? this.getCycle(cycleId) : this.currentCycle();
    if (!cycle) return { cycle: null, rows: [], workdays: [], teachers: [] };
    this.markStaleIncomplete();
    const today = this.today();
    from = from || cycle.start_date;
    to = to || cycle.end_date;
    const teachers = this.s.all(`SELECT DISTINCT t.* FROM teachers t WHERE t.id IN (
        SELECT teacher_id FROM cycle_teachers WHERE cycle_id = ?
        UNION SELECT teacher_id FROM attendance WHERE cycle_id = ? AND deleted = 0)`, [cycle.id, cycle.id])
      .filter((t) => this._matchesFilters(t, filters));
    const participants = new Set(this.cycleParticipantIds(cycle.id));
    const tIds = new Set(teachers.map((t) => t.id));
    const recs = this.s.all(`SELECT * FROM attendance WHERE cycle_id = ? AND deleted = 0 AND date >= ? AND date <= ? ORDER BY COALESCE(check_in, check_out)`,
      [cycle.id, from, to]).filter((r) => tIds.has(r.teacher_id));
    const absentSet = new Set(this.s.all('SELECT teacher_id, date FROM absences WHERE cycle_id = ? AND date >= ? AND date <= ?', [cycle.id, from, to])
      .filter((a) => tIds.has(a.teacher_id)).map((a) => `${a.teacher_id}|${a.date}`));
    const lateWhy = new Map(this.s.all('SELECT teacher_id, date, reason, notes FROM late_reasons WHERE date >= ? AND date <= ?', [from, to])
      .map((x) => [`${x.teacher_id}|${x.date}`, x]));
    const holidays = new Set(cycle.holidays);
    const isWorkday = (d) => d >= cycle.start_date && d <= cycle.end_date && cycle.work_days.includes(T.weekday(d)) && !holidays.has(d);
    const workdays = T.eachDate(from, to).filter(isWorkday);
    const byKey = new Map();
    for (const r of recs) {
      const k = `${r.teacher_id}|${r.date}`;
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(r);
    }
    const startMin = T.hmToMin(cycle.start_time); const endMin = T.hmToMin(cycle.end_time);
    const rows = [];
    for (const t of teachers) {
      const dates = new Set();
      for (const k of byKey.keys()) if (k.startsWith(`${t.id}|`)) dates.add(k.split('|')[1]);
      if (includeAbsent) for (const k of absentSet) if (k.startsWith(`${t.id}|`)) dates.add(k.split('|')[1]);
      for (const d of [...dates].sort()) {
        const list = byKey.get(`${t.id}|${d}`) || [];
        const base = {
          date: d, weekday: T.weekday(d), teacher_id: t.id, personal_no: t.personal_no, name: t.name,
          school: t.school, subject: t.subject, group_name: t.group_name, active: t.active, workday: isWorkday(d),
        };
        if (!list.length) {
          if (!includeAbsent || !absentSet.has(`${t.id}|${d}`)) continue;
          rows.push({ ...base, status: 'absent', sessions: 0, worked: 0, first_in: null, last_out: null, late: 0, early: 0, overtime: 0, open: 0, incomplete: 0 });
          continue;
        }
        const closed = list.filter((r) => r.status === 'closed');
        const open = list.filter((r) => r.status === 'open').length;
        const incomplete = list.filter((r) => r.status === 'incomplete').length;
        const worked = closed.reduce((s, r) => s + T.diffMinutes(r.check_in, r.check_out), 0);
        const ins = list.map((r) => r.check_in).filter(Boolean).sort();
        const outs = list.map((r) => r.check_out).filter(Boolean).sort();
        const firstIn = ins[0] || null;
        const lastOut = !open && outs.length ? outs[outs.length - 1] : null;
        let late = 0; let early = 0;
        if (base.workday && firstIn) {
          const m = T.minuteOfDay(firstIn) - startMin;
          if (m > cycle.late_grace) late = m;
        }
        if (base.workday && lastOut && !open && !incomplete) {
          const m = endMin - T.minuteOfDay(lastOut);
          if (m > cycle.early_grace) early = m;
        }
        let status = 'present';
        if (open) status = 'in';
        else if (incomplete) status = 'incomplete';
        const overtime = worked > cycle.overtime_after ? worked - cycle.overtime_after : 0;
        const why = late ? lateWhy.get(`${t.id}|${d}`) : null;
        rows.push({ ...base, status, sessions: list.length, worked, first_in: firstIn, last_out: lastOut, late, early, overtime, open, incomplete,
          late_reason: why ? why.reason : null, late_notes: why ? why.notes : null,
          early_reason: (() => { const x = [...list].reverse().find((y) => y.early_reason); return x ? x.early_reason : null; })(),
          early_notes: (() => { const x = [...list].reverse().find((y) => y.early_reason); return x ? x.early_notes : null; })(),
          records: list.map((r) => ({ id: r.id, check_in: r.check_in, check_out: r.check_out, status: r.status, source: r.source, early_reason: r.early_reason })) });
      }
    }
    return { cycle, rows, workdays, teachers, from, to, participants };
  }

  teacherTotals(args = {}) {
    const ds = this.dailySummary(args);
    const map = new Map();
    for (const t of ds.teachers) {
      map.set(t.id, {
        teacher_id: t.id, personal_no: t.personal_no, name: t.name, school: t.school, subject: t.subject,
        group_name: t.group_name, active: t.active, present_days: 0, absent_days: 0, worked: 0, sessions: 0,
        late_days: 0, late: 0, early_days: 0, early: 0, overtime_days: 0, overtime: 0, incomplete: 0, avg: 0, in_now: 0,
      });
    }
    for (const r of ds.rows) {
      const m = map.get(r.teacher_id);
      if (!m) continue;
      if (r.status === 'absent') { m.absent_days++; continue; }
      m.present_days++;
      m.worked += r.worked; m.sessions += r.sessions;
      if (r.late) { m.late_days++; m.late += r.late; }
      if (r.early) { m.early_days++; m.early += r.early; }
      if (r.overtime) { m.overtime_days++; m.overtime += r.overtime; }
      m.incomplete += r.incomplete;
      m.in_now += r.open;
    }
    const rows = [...map.values()].map((m) => ({
      ...m,
      avg: m.present_days ? Math.round(m.worked / m.present_days) : 0,
      attendance_rate: (m.present_days + m.absent_days) ? Math.round((m.present_days / (m.present_days + m.absent_days)) * 1000) / 10 : null,
    }));
    return { ...ds, totals: rows };
  }

  groupTotals(by, args = {}) {
    const field = { subject: 'subject', school: 'school', group: 'group_name' }[by];
    if (!field) throw new AppError('INVALID_REPORT');
    const { totals, cycle } = this.teacherTotals(args);
    const map = new Map();
    for (const t of totals) {
      const k = t[field] || '—';
      if (!map.has(k)) map.set(k, { key: k, teachers: 0, present_days: 0, absent_days: 0, worked: 0, late_days: 0, late: 0, early_days: 0, overtime_days: 0, overtime: 0, incomplete: 0 });
      const g = map.get(k);
      g.teachers++; g.present_days += t.present_days; g.absent_days += t.absent_days; g.worked += t.worked;
      g.late_days += t.late_days; g.late += t.late; g.early_days += t.early_days; g.overtime_days += t.overtime_days; g.overtime += t.overtime; g.incomplete += t.incomplete;
    }
    const rows = [...map.values()].map((g) => ({
      ...g,
      avg: g.present_days ? Math.round(g.worked / g.present_days) : 0,
      attendance_rate: (g.present_days + g.absent_days) ? Math.round((g.present_days / (g.present_days + g.absent_days)) * 1000) / 10 : null,
    })).sort((a, b) => String(a.key).localeCompare(String(b.key), 'ar'));
    return { cycle, rows };
  }

  dashboard({ cycleId, from, to } = {}) {
    const cycle = cycleId ? this.getCycle(cycleId) : this.currentCycle();
    const settings = this.getSettings();
    if (!cycle) return { cycle: null };
    const today = this.today();
    from = from || cycle.start_date;
    to = to || (today < cycle.end_date ? (today < cycle.start_date ? cycle.end_date : today) : cycle.end_date);
    const participants = this.s.all(`SELECT t.* FROM teachers t JOIN cycle_teachers ct ON ct.teacher_id = t.id
      WHERE ct.cycle_id = ? AND t.active = 1`, [cycle.id]);
    const totalTeachers = participants.length;

    const todaySum = this.dailySummary({ cycleId: cycle.id, from: today, to: today });
    const tRows = todaySum.rows;
    const presentRows = tRows.filter((r) => r.status !== 'absent');
    const presentToday = presentRows.length;
    const absentRowsToday = tRows.filter((r) => r.status === 'absent');
    const inNow = this.s.get("SELECT COUNT(DISTINCT teacher_id) AS n FROM attendance WHERE cycle_id = ? AND status='open' AND deleted=0", [cycle.id]).n;
    const leftToday = presentRows.filter((r) => !r.open).length;
    const absentToday = absentRowsToday.length;
    const lateToday = presentRows.filter((r) => r.late > 0).length;
    const incompleteAll = this.s.get("SELECT COUNT(*) AS n FROM attendance WHERE cycle_id = ? AND status='incomplete' AND deleted=0", [cycle.id]).n;
    const todayMinutes = presentRows.reduce((s, r) => s + r.worked, 0);

    const range = this.dailySummary({ cycleId: cycle.id, from, to });
    const rangePresent = range.rows.filter((r) => r.status !== 'absent');
    const rangeMinutes = rangePresent.reduce((s, r) => s + r.worked, 0);
    const rangeAbsent = range.rows.filter((r) => r.status === 'absent').length;
    const rangeLate = rangePresent.filter((r) => r.late > 0).length;
    const cycleMinutes = this.s.all("SELECT check_in, check_out FROM attendance WHERE cycle_id = ? AND status='closed' AND deleted=0", [cycle.id])
      .reduce((s, r) => s + T.diffMinutes(r.check_in, r.check_out), 0);

    const daily = range.workdays.filter((d) => d <= today).map((d) => {
      const dr = range.rows.filter((r) => r.date === d);
      const present = dr.filter((r) => r.status !== 'absent').length;
      return {
        date: d, weekday: T.weekday(d), present, absent: dr.filter((r) => r.status === 'absent').length,
        late: dr.filter((r) => r.late > 0).length,
        hours: Math.round((dr.reduce((s, r) => s + r.worked, 0) / 60) * 10) / 10,
      };
    });
    // include non-working days that had attendance or recorded absences
    const extra = [...new Set(range.rows.map((r) => r.date))].filter((d) => !daily.some((x) => x.date === d));
    for (const d of extra) {
      const dr = range.rows.filter((r) => r.date === d);
      daily.push({ date: d, weekday: T.weekday(d), present: dr.filter((r) => r.status !== 'absent').length, absent: dr.filter((r) => r.status === 'absent').length, late: 0,
        hours: Math.round((dr.reduce((s, r) => s + r.worked, 0) / 60) * 10) / 10 });
    }
    daily.sort((a, b) => a.date.localeCompare(b.date));

    const bySubjectMap = new Map();
    for (const r of rangePresent) {
      const k = r.subject || '—';
      bySubjectMap.set(k, (bySubjectMap.get(k) || 0) + r.worked);
    }
    const bySubject = [...bySubjectMap.entries()].map(([name, m]) => ({ name, hours: Math.round((m / 60) * 10) / 10 }))
      .sort((a, b) => b.hours - a.hours);

    // hourly arrival distribution for today
    const arrivals = {};
    for (const r of presentRows) if (r.first_in) { const h = r.first_in.slice(11, 13); arrivals[h] = (arrivals[h] || 0) + 1; }

    const recentRecs = this.s.all(`SELECT a.id, a.check_in, a.check_out, a.status, a.source, t.name, t.subject FROM attendance a
      JOIN teachers t ON t.id = a.teacher_id WHERE a.deleted = 0 ORDER BY a.updated_at DESC, a.id DESC LIMIT 30`);
    const events = [];
    for (const r of recentRecs) {
      if (r.check_in) events.push({ type: 'in', time: r.check_in, name: r.name, subject: r.subject, source: r.source, id: r.id });
      if (r.check_out) events.push({ type: 'out', time: r.check_out, name: r.name, subject: r.subject, source: r.source, id: r.id,
        minutes: r.check_in ? T.diffMinutes(r.check_in, r.check_out) : null });
    }
    events.sort((a, b) => b.time.localeCompare(a.time));

    // live overtime today: closed minutes plus the currently open session
    const nowStr = this.now();
    const openToday = this.s.all("SELECT teacher_id, check_in FROM attendance WHERE cycle_id = ? AND status='open' AND deleted=0 AND date = ?", [cycle.id, today]);
    const overtimeToday = presentRows.map((r) => {
      const live = openToday.filter((o) => o.teacher_id === r.teacher_id).reduce((s, o) => s + T.diffMinutes(o.check_in, nowStr), 0);
      const total = r.worked + live;
      return { teacher_id: r.teacher_id, name: r.name, subject: r.subject, total, over: Math.max(0, total - cycle.overtime_after), isIn: r.open > 0 };
    }).filter((x) => x.over > 0).sort((a, b) => b.over - a.over);
    const rangeOvertime = rangePresent.filter((r) => r.overtime > 0);
    const teacherDays = rangePresent.filter((r) => r.worked > 0).length;
    return {
      cycle, from, to, today,
      kpi: {
        totalTeachers, presentToday, inNow, leftToday, absentToday, lateToday,
        notCheckedOut: inNow + incompleteAll, incomplete: incompleteAll,
        attendanceRate: totalTeachers ? Math.round((presentToday / totalTeachers) * 1000) / 10 : 0,
        todayMinutes, rangeMinutes, cycleMinutes,
        avgMinutes: teacherDays ? Math.round(rangeMinutes / teacherDays) : 0,
        rangeAttendanceRate: (rangePresent.length + rangeAbsent) ? Math.round((rangePresent.length / (rangePresent.length + rangeAbsent)) * 1000) / 10 : 0,
        rangeAbsent, rangeLate,
        overtimeToday: overtimeToday.length,
        rangeOvertimeCases: rangeOvertime.length,
        rangeOvertimeMinutes: rangeOvertime.reduce((s, r) => s + r.overtime, 0),
        workdays: range.workdays.length, workdaysElapsed: range.workdays.filter((d) => d <= today).length,
      },
      daily, bySubject,
      arrivals: Object.entries(arrivals).sort().map(([h, n]) => ({ hour: `${h}:00`, count: n })),
      recent: events.slice(0, 15),
      overtimeToday,
      dailyMinutes: cycle.daily_minutes, overtimeAfter: cycle.overtime_after,
      officialStart: cycle.start_time, officialEnd: cycle.end_time,
      settingsName: settings.systemName,
    };
  }

  /** Distinct values for filters. */
  filterOptions(cycleId) {
    const cycle = cycleId ? this.getCycle(cycleId) : this.currentCycle();
    const vals = (f) => this.s.all(`SELECT DISTINCT ${f} AS v FROM teachers WHERE ${f} IS NOT NULL AND ${f} <> '' ORDER BY ${f}`).map((r) => r.v);
    const merge = (a, b) => [...new Set([...(a || []), ...(b || [])])].sort((x, y) => String(x).localeCompare(String(y), 'ar'));
    return {
      schools: vals('school'),
      subjects: merge(vals('subject'), cycle ? cycle.subjects : []),
      teachers: this.s.all('SELECT id, name, personal_no FROM teachers ORDER BY name').map((t) => ({ id: t.id, name: t.name, personal_no: t.personal_no })),
    };
  }
}

module.exports = { Rasd, AppError, DEFAULT_SETTINGS, normalizeDigits, ID_LENGTH };
