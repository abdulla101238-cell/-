'use strict';
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { encrypt, decrypt, isEncrypted } = require('./crypto');

let SQL = null;
async function loadSql() {
  if (SQL) return SQL;
  // The hosted (bundled) server embeds the wasm file and passes it in globalThis.__SQL_WASM__.
  const wasmBinary = globalThis.__SQL_WASM__ || fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm'));
  SQL = await initSqlJs({ wasmBinary });
  return SQL;
}

const MIGRATIONS = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login TEXT
  );
  CREATE TABLE IF NOT EXISTS cycles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    academic_year TEXT,
    semester TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    work_days TEXT NOT NULL DEFAULT '[0,1,2,3,4]',
    holidays TEXT NOT NULL DEFAULT '[]',
    start_time TEXT NOT NULL DEFAULT '07:00',
    end_time TEXT NOT NULL DEFAULT '14:00',
    late_grace INTEGER NOT NULL DEFAULT 10,
    early_grace INTEGER NOT NULL DEFAULT 10,
    subjects TEXT NOT NULL DEFAULT '[]',
    groups_list TEXT NOT NULL DEFAULT '[]',
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    is_current INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    personal_no TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    school TEXT,
    subject TEXT,
    group_name TEXT,
    phone TEXT,
    notes TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cycle_teachers (
    cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    added_at TEXT NOT NULL,
    PRIMARY KEY (cycle_id, teacher_id)
  );
  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cycle_id INTEGER NOT NULL REFERENCES cycles(id),
    teacher_id INTEGER NOT NULL REFERENCES teachers(id),
    date TEXT NOT NULL,
    check_in TEXT,
    check_out TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    source TEXT NOT NULL DEFAULT 'kiosk',
    notes TEXT,
    deleted INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_att_teacher_date ON attendance(teacher_id, date);
  CREATE INDEX IF NOT EXISTS idx_att_cycle_date ON attendance(cycle_id, date);
  CREATE INDEX IF NOT EXISTS idx_att_status ON attendance(status);
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER,
    admin_name TEXT,
    action TEXT NOT NULL,
    entity TEXT,
    entity_id INTEGER,
    before_data TEXT,
    after_data TEXT,
    reason TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
  CREATE TABLE IF NOT EXISTS kiosk_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    personal_no TEXT,
    teacher_id INTEGER,
    message TEXT,
    resolved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  `,
  // v2: overtime per cycle, persistent admin sessions, reset settings that became fixed or device-local
  `
  ALTER TABLE cycles ADD COLUMN daily_minutes INTEGER NOT NULL DEFAULT 420;
  ALTER TABLE cycles ADD COLUMN overtime_after INTEGER NOT NULL DEFAULT 450;
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    last_at TEXT NOT NULL
  );
  DELETE FROM settings WHERE key IN ('idMinLen','idMaxLen','adminIdleMin','kioskOnStart','autoStart','systemName','systemNameEn');
  `,
  // v3: account types – 'full' (everything) or 'limited' (no settings, backups or account management)
  `
  ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'full';
  `,
  // v4: absences are entered by hand (not every teacher marks every day) – nothing is counted absent automatically
  `
  CREATE TABLE IF NOT EXISTS absences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cycle_id INTEGER NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    notes TEXT,
    created_by TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (cycle_id, teacher_id, date)
  );
  CREATE INDEX IF NOT EXISTS idx_abs_date ON absences(date);
  `,
  // v5: reason for each late arrival (late = first check-in after start time + grace, e.g. after 07:10)
  `
  CREATE TABLE IF NOT EXISTS late_reasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    reason TEXT NOT NULL,
    notes TEXT,
    created_by TEXT,
    updated_at TEXT NOT NULL,
    UNIQUE (teacher_id, date)
  );
  CREATE INDEX IF NOT EXISTS idx_late_date ON late_reasons(date);
  `,
  // v6: reason for checking out before the end of the working day (saved on that record)
  `
  ALTER TABLE attendance ADD COLUMN early_reason TEXT;
  ALTER TABLE attendance ADD COLUMN early_notes TEXT;
  `,
];

class Store {
  constructor(sqlDb, { file, key }) {
    this.db = sqlDb;
    this.file = file;
    this.key = key;
    this.txDepth = 0;
    this.dirty = false;
    this._pragmas();
  }

  static async open({ file, key = null }) {
    const SQLlib = await loadSql();
    let sqlDb;
    if (file && fs.existsSync(file)) {
      let buf = fs.readFileSync(file);
      if (isEncrypted(buf)) {
        if (!key) throw new Error('DB_KEY_REQUIRED');
        buf = decrypt(buf, key);
      }
      sqlDb = new SQLlib.Database(new Uint8Array(buf));
    } else {
      sqlDb = new SQLlib.Database();
    }
    const store = new Store(sqlDb, { file, key });
    store.migrate();
    return store;
  }

  /** Create a Store from raw (decrypted) sqlite bytes – used to validate backups. */
  static async fromBytes(bytes) {
    const SQLlib = await loadSql();
    const s = new Store(new SQLlib.Database(new Uint8Array(bytes)), { file: null, key: null });
    s.migrate();
    return s;
  }

  _pragmas() {
    this.db.run('PRAGMA foreign_keys = ON;');
  }

  migrate() {
    this.db.run('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);');
    const row = this.get("SELECT value FROM meta WHERE key='schema_version'");
    let v = row ? Number(row.value) : 0;
    this.migratedNow = v < MIGRATIONS.length;
    while (v < MIGRATIONS.length) {
      this.db.exec('BEGIN');
      try {
        this.db.exec(MIGRATIONS[v]);
        v += 1;
        this.db.run("INSERT OR REPLACE INTO meta(key,value) VALUES('schema_version', ?)", [String(v)]);
        this.db.exec('COMMIT');
      } catch (e) {
        this.db.exec('ROLLBACK');
        throw e;
      }
      this.dirty = true;
    }
    if (this.dirty) this.persist();
  }

  all(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  }

  get(sql, params = []) {
    return this.all(sql, params)[0] || null;
  }

  run(sql, params = []) {
    this.db.run(sql, params);
    const changes = this.db.getRowsModified();
    const idRow = this.db.exec('SELECT last_insert_rowid() AS id');
    const lastId = idRow.length ? idRow[0].values[0][0] : null;
    this.dirty = true;
    if (this.txDepth === 0) this.persist();
    return { changes, lastId };
  }

  transaction(fn) {
    if (this.txDepth > 0) {
      this.txDepth += 1;
      try { return fn(); } finally { this.txDepth -= 1; }
    }
    this.db.exec('BEGIN');
    this.txDepth = 1;
    try {
      const res = fn();
      this.db.exec('COMMIT');
      this.txDepth = 0;
      this.persist();
      return res;
    } catch (e) {
      try { this.db.exec('ROLLBACK'); } catch (_) { /* ignore */ }
      this.txDepth = 0;
      throw e;
    }
  }

  exportBytes() {
    const bytes = Buffer.from(this.db.export());
    this._pragmas(); // export() reopens the database and resets pragmas
    return bytes;
  }

  /** Write the database atomically to disk (tmp file + fsync + rename). */
  persist() {
    if (!this.file) { this.dirty = false; if (this.onChange) this.onChange(); return; }
    let bytes = this.exportBytes();
    if (this.key) bytes = encrypt(bytes, this.key);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeSync(fd, bytes);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, this.file);
    this.dirty = false;
  }

  close() {
    if (this.dirty) this.persist();
    this.db.close();
  }
}

module.exports = { Store, loadSql };
