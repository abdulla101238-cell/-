'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const QRCode = require('qrcode');
const { AppError } = require('./services');
const { readTeachersBuffer, templateBuffer, reportBuffer } = require('./excel');
const { reportHtml } = require('./printing');
const T = require('./time');

/**
 * All API endpoints shared by every client (local window, other computers, phones).
 * ctx: { svc, backups, port, renderPdf(html, opts) -> Buffer, replaceDatabase(raw, actor, reason), letterhead() }
 * Each entry: { admin: boolean, read?: boolean, fn(args, meta) } where meta = { admin, token }.
 */
function createHandlers(ctx) {
  const H = {};
  const pub = (name, fn, read = false) => { H[name] = { admin: false, read, fn }; };
  const adm = (name, fn, read = false) => { H[name] = { admin: true, read, fn }; };
  // full-access accounts only (settings, backups, account management)
  const full = (name, fn, read = false) => adm(name, (args, m) => {
    if (!m.admin || m.admin.role === 'limited') throw new AppError('FORBIDDEN');
    return fn(args, m);
  }, read);
  const file = (name, mime, buffer) => ({ __file: { name, mime, buffer } });
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const reportExtras = (report) => {
    const s = ctx.svc.getSettings();
    const en = report.rtl === false;
    return {
      ...report,
      header: s.reportHeader || ctx.letterhead(),
      principal: {
        name: (en ? s.principalNameEn : s.principalName) || s.principalName,
        title: (en ? s.principalTitleEn : s.principalTitle) || s.principalTitle,
        signLabel: en ? 'Signature' : 'التوقيع',
      },
      org1: en ? s.ministryNameEn : s.ministryName,
      org2: en ? s.schoolNameEn : s.schoolName,
      org3: en ? s.committeeNameEn : s.committeeName,
      landscape: report.landscape ?? report.columns.length > 7,
    };
  };

  /* ───── public ───── */
  pub('app:info', () => ({ version: require('../../package.json').version, dataDir: ctx.dataDir }), true);
  pub('settings:public', () => ctx.svc.getPublicSettings(), true);
  pub('kiosk:lookup', ([no]) => ctx.svc.kioskLookup(no), true);
  pub('kiosk:checkIn', ([no, opts]) => ctx.svc.checkIn(no, opts && typeof opts === 'object' ? { lateReason: opts.lateReason, lateNotes: opts.lateNotes } : {}));
  pub('kiosk:checkOut', ([no, opts]) => ctx.svc.checkOut(no, opts && typeof opts === 'object' ? { earlyReason: opts.earlyReason, earlyNotes: opts.earlyNotes } : {}));
  pub('auth:verify', ([{ username, password }]) => {
    if (!ctx.svc.verifyAnyAdmin(username, password)) throw new AppError('INVALID_LOGIN');
    return true;
  }, true);
  pub('auth:setup', ([data]) => {
    if (ctx.svc.hasAdmins()) throw new AppError('ALREADY_SETUP');
    const admin = ctx.svc.createAdmin(data.admin);
    if (data.settings) ctx.svc.setSettings(data.settings, admin);
    if (data.cycle && data.cycle.name) ctx.svc.createCycle({ ...data.cycle, make_current: true, include_all_teachers: true }, admin);
    return { admin, token: ctx.svc.createSession(admin.id) };
  });
  pub('auth:login', ([{ username, password }]) => {
    const admin = ctx.svc.login(username, password);
    return { admin, token: ctx.svc.createSession(admin.id) };
  }, true);
  pub('auth:logout', (args, meta) => { ctx.svc.endSession(meta.token); return true; }, true);
  pub('auth:session', (args, meta) => { try { return ctx.svc.sessionAdmin(meta.token); } catch (_) { return null; } }, true);

  /* ───── admin ───── */
  adm('auth:changePassword', ([{ oldPassword, newPassword }], m) => ctx.svc.changeOwnPassword(m.admin, oldPassword, newPassword));
  full('admins:list', () => ctx.svc.listAdmins(), true);
  full('admins:create', ([d], m) => ctx.svc.createAdmin(d, m.admin));
  full('admins:update', ([id, d], m) => ctx.svc.updateAdmin(id, d, m.admin));

  full('settings:get', () => ctx.svc.getSettings(), true);
  full('settings:set', ([patch], m) => {
    const before = ctx.svc.getSettings();
    const r = ctx.svc.setSettings(patch, m.admin);
    const after = ctx.svc.getSettings();
    // a new duration starts counting now for the admin who changed it, so they are not logged out on the spot
    if (before.adminSessionHours !== after.adminSessionHours || before.adminIdleMin !== after.adminIdleMin) ctx.svc.renewSession(m.token);
    return r;
  });
  full('system:wipe', async ([password], m) => {
    if (!ctx.svc.verifyAdminPassword(m.admin.id, password)) throw new AppError('WRONG_PASSWORD');
    await ctx.backups.create('prewipe');
    return ctx.svc.wipeAll(m.admin, password);
  });
  full('network:info', async () => {
    const urls = [];
    if (ctx.publicUrl) urls.push(ctx.publicUrl());
    else {
      for (const list of Object.values(os.networkInterfaces())) {
        for (const a of list || []) if (a.family === 'IPv4' && !a.internal) urls.push(`http://${a.address}:${ctx.port}`);
      }
    }
    const out = [];
    for (const url of urls) {
      const ip = url;
      out.push({ ip, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: '#132840', light: '#ffffff' } }) });
    }
    return { port: ctx.port, addresses: out, clients: ctx.clientCount(), cloud: !!ctx.publicUrl };
  }, true);

  adm('work:get', () => ctx.svc.getWork());
  full('work:set', ([d], m) => ctx.svc.setWork(d, m.admin));
  adm('cycles:list', () => ctx.svc.listCycles(), true);
  adm('cycles:get', ([id]) => ({ ...ctx.svc.getCycle(id), participantIds: ctx.svc.cycleParticipantIds(id) }), true);
  full('cycles:create', ([d], m) => ctx.svc.createCycle(d, m.admin));
  full('cycles:update', ([id, d], m) => ctx.svc.updateCycle(id, d, m.admin));
  full('cycles:setCurrent', ([id], m) => ctx.svc.setCurrentCycle(id, m.admin));
  full('cycles:archive', ([id, archived], m) => ctx.svc.archiveCycle(id, archived, m.admin));
  full('cycles:delete', ([id, reason], m) => ctx.svc.deleteCycle(id, reason, m.admin));
  full('cycles:setParticipants', ([id, ids], m) => ctx.svc.setParticipants(id, ids, m.admin));

  adm('teachers:list', ([q]) => ctx.svc.listTeachers(q || {}), true);
  adm('teachers:create', ([d, opts], m) => ctx.svc.createTeacher(d, m.admin, opts));
  adm('teachers:update', ([id, d], m) => ctx.svc.updateTeacher(id, d, m.admin));
  adm('teachers:setActive', ([id, active, reason], m) => ctx.svc.setTeacherActive(id, active, reason, m.admin));
  adm('teachers:delete', ([id, reason], m) => ctx.svc.deleteTeacher(id, reason, m.admin));
  adm('teachers:template', async ([lang]) => file(lang === 'en' ? 'AlHiddControl-teachers-template.xlsx' : 'نموذج-بيانات-المعلمين.xlsx', XLSX, await templateBuffer(lang)), true);
  adm('teachers:importParse', async ([{ name, base64 }]) => {
    const rows = await readTeachersBuffer(Buffer.from(base64, 'base64'), name);
    return { file: name, ...ctx.svc.previewImport(rows), raw: rows };
  }, true);
  adm('teachers:importCommit', ([rows, opts], m) => ctx.svc.commitImport(rows, opts, m.admin));

  adm('attendance:list', ([q]) => ctx.svc.listAttendance(q || {}), true);
  full('attendance:add', ([d, reason], m) => ctx.svc.addRecord(d, reason, m.admin));
  full('attendance:update', ([id, d, reason], m) => ctx.svc.updateRecord(id, d, reason, m.admin));
  full('attendance:delete', ([id, reason], m) => ctx.svc.deleteRecord(id, reason, m.admin));
  full('attendance:bulkClose', ([d, reason], m) => ctx.svc.bulkClose(d, reason, m.admin));
  adm('attendance:presentNow', () => ctx.svc.presentNow(), true);
  adm('absence:day', ([q]) => ctx.svc.absenceDay(q || {}), true);
  adm('absence:list', ([q]) => ctx.svc.listAbsences(q || {}), true);
  adm('absence:set', ([d], m) => ctx.svc.setAbsence(d || {}, m.admin));
  adm('late:day', ([q]) => ctx.svc.lateDay(q || {}), true);
  adm('late:set', ([d], m) => ctx.svc.setLateReason(d || {}, m.admin));

  adm('stats:dashboard', ([q]) => ctx.svc.dashboard(q || {}), true);
  adm('stats:daily', ([q]) => { const r = ctx.svc.dailySummary(q || {}); return { cycle: r.cycle, rows: r.rows, workdays: r.workdays, from: r.from, to: r.to }; }, true);
  adm('stats:totals', ([q]) => { const r = ctx.svc.teacherTotals(q || {}); return { cycle: r.cycle, rows: r.totals, workdays: r.workdays, from: r.from, to: r.to }; }, true);
  adm('stats:groups', ([by, q]) => ctx.svc.groupTotals(by, q || {}), true);
  adm('stats:filterOptions', ([cycleId]) => ctx.svc.filterOptions(cycleId), true);

  adm('export:excel', async ([report], m) => {
    const buf = await reportBuffer(reportExtras(report));
    ctx.svc.audit(m.admin, 'report.export_excel', 'report', null, null, { title: report.title }, null);
    return file(`${report.fileName || 'AlHiddControl-report'}.xlsx`, XLSX, buf);
  }, true);
  adm('export:pdf', async ([report], m) => {
    const rep = reportExtras(report);
    const pdf = await ctx.renderPdf(reportHtml(rep), { landscape: rep.landscape, footer: `${rep.org2} — ${T.nowStr()}`, rtl: rep.rtl !== false });
    ctx.svc.audit(m.admin, 'report.export_pdf', 'report', null, null, { title: report.title }, null);
    return file(`${report.fileName || 'AlHiddControl-report'}.pdf`, 'application/pdf', pdf);
  }, true);
  adm('export:printHtml', ([report]) => {
    const rep = reportExtras(report);
    return { html: reportHtml(rep, { fontBase: '/report-assets/fonts/' }), landscape: rep.landscape };
  }, true);

  full('backup:list', async () => ({ list: await ctx.backups.list(), dir: ctx.backups.dir || '' }), true);
  full('backup:create', async (a, m) => { const r = await ctx.backups.create('manual'); ctx.svc.audit(m.admin, 'backup.create', 'system', null, null, r, null); return r; });
  full('backup:restoreLocal', async ([name, password], m) => {
    if (!ctx.svc.verifyAdminPassword(m.admin.id, password)) throw new AppError('WRONG_PASSWORD');
    const raw = await ctx.backups.readLocal(name);
    await ctx.replaceDatabase(raw, m.admin, `restore ${name}`);
    return true;
  });
  full('backup:exportPortable', ([password], m) => {
    const buf = ctx.backups.portableBuffer(password);
    ctx.svc.audit(m.admin, 'backup.export', 'system', null, null, null, null);
    return file(`AlHiddControl-backup-${T.today().replace(/-/g, '')}.rasd`, 'application/octet-stream', buf);
  }, true);
  full('backup:importPortable', async ([{ base64, password, adminPassword }], m) => {
    if (!ctx.svc.verifyAdminPassword(m.admin.id, adminPassword)) throw new AppError('WRONG_PASSWORD');
    const raw = await ctx.backups.readPortableBuffer(Buffer.from(base64, 'base64'), password);
    await ctx.replaceDatabase(raw, m.admin, 'import portable backup');
    return true;
  });

  return H;
}

module.exports = { createHandlers };
