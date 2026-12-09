'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Menu, globalShortcut, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Store } = require('./lib/db');
const { Rasd, AppError } = require('./lib/services');
const { BackupManager } = require('./lib/backup');
const { readTeachersFile, writeTemplate, writeReport } = require('./lib/excel');
const { reportHtml, footerTemplate } = require('./lib/printing');
const T = require('./lib/time');

const isDev = !!process.env.VITE_DEV_SERVER_URL;
if (process.env.RASD_DATA_DIR) app.setPath('userData', process.env.RASD_DATA_DIR);
app.setAppUserModelId('bh.edu.alhidd.rasd');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const ctx = {
  win: null,
  store: null,
  svc: null,
  backups: null,
  key: null,
  session: null, // { admin, last }
  timers: [],
};

/* ───────────────────────── encryption key ───────────────────────── */
function loadKey() {
  const file = path.join(app.getPath('userData'), 'rasd.key');
  const canSafe = (() => { try { return safeStorage.isEncryptionAvailable(); } catch (_) { return false; } })();
  if (fs.existsSync(file)) {
    const txt = fs.readFileSync(file, 'utf8').trim();
    if (txt.startsWith('SS1:')) return Buffer.from(safeStorage.decryptString(Buffer.from(txt.slice(4), 'base64')), 'hex');
    if (txt.startsWith('PL1:')) return Buffer.from(txt.slice(4), 'hex');
    throw new Error('INVALID_KEY_FILE');
  }
  const key = crypto.randomBytes(32);
  const content = canSafe ? `SS1:${safeStorage.encryptString(key.toString('hex')).toString('base64')}` : `PL1:${key.toString('hex')}`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, { mode: 0o600 });
  return key;
}

function dbFile() { return path.join(app.getPath('userData'), 'data', 'rasd.db'); }

async function openDatabase() {
  ctx.key = loadKey();
  ctx.store = await Store.open({ file: dbFile(), key: ctx.key });
  ctx.svc = new Rasd(ctx.store);
  ctx.backups = new BackupManager({ dir: path.join(app.getPath('userData'), 'backups'), key: ctx.key, getStore: () => ctx.store });
}

async function replaceDatabase(rawBytes, actor, reason) {
  ctx.backups.create('prerestore');
  ctx.store.close();
  const tmpStore = await Store.fromBytes(rawBytes);
  tmpStore.file = dbFile();
  tmpStore.key = ctx.key;
  tmpStore.persist();
  ctx.store = tmpStore;
  ctx.svc = new Rasd(ctx.store);
  ctx.session = null;
  ctx.svc.audit(actor ? { id: null, full_name: actor.full_name } : null, 'backup.restore', 'system', null, null, null, reason);
  applySystemSettings();
}

/* ───────────────────────── system integration ───────────────────────── */
function applySystemSettings() {
  const s = ctx.svc.getSettings();
  try {
    if (process.platform === 'win32' || process.platform === 'darwin') {
      app.setLoginItemSettings({ openAtLogin: !!s.autoStart, args: s.kioskOnStart ? ['--kiosk'] : [] });
    }
  } catch (_) { /* ignore */ }
  nativeTheme.themeSource = s.theme === 'dark' ? 'dark' : 'light';
}

function runAutoBackup(force = false) {
  try {
    const s = ctx.svc.getSettings();
    const hours = Number(s.autoBackupHours) || 0;
    if (!hours && !force) return;
    const last = ctx.backups.lastAutoTime();
    if (force || !last || (Date.now() - last.getTime()) / 3600000 >= hours) {
      ctx.backups.create('auto');
      ctx.backups.prune(Number(s.backupKeep) || 30);
    }
  } catch (e) { console.error('auto backup failed', e); }
}

function startTimers() {
  ctx.timers.push(setInterval(() => { try { ctx.svc.markStaleIncomplete(); } catch (_) { /* ignore */ } }, 60 * 1000));
  ctx.timers.push(setInterval(() => runAutoBackup(false), 10 * 60 * 1000));
}

/* ───────────────────────── window ───────────────────────── */
function createWindow() {
  const s = ctx.svc.getSettings();
  const kiosk = s.kioskOnStart || process.argv.includes('--kiosk');
  ctx.win = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: s.theme === 'dark' ? '#0b1626' : '#f6f4ef',
    title: 'RASD | رصد',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    kiosk,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: isDev,
    },
  });
  Menu.setApplicationMenu(null);
  ctx.win.once('ready-to-show', () => { ctx.win.show(); if (!kiosk) ctx.win.maximize(); });
  ctx.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ctx.win.webContents.on('will-navigate', (e, url) => {
    const allowed = isDev ? url.startsWith(process.env.VITE_DEV_SERVER_URL) : url.startsWith('file://');
    if (!allowed) e.preventDefault();
  });
  ctx.win.on('close', (e) => {
    if (ctx.win.isKiosk() && !ctx.allowQuit) {
      e.preventDefault();
      ctx.win.webContents.send('kiosk:exit-request');
    }
  });
  if (isDev) ctx.win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else ctx.win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

/* ───────────────────────── IPC helpers ───────────────────────── */
function wrap(fn) {
  return async (event, ...args) => {
    try {
      const data = await fn(event, ...args);
      return { ok: true, data };
    } catch (e) {
      if (!(e instanceof AppError) && !e.code) console.error(e);
      return { ok: false, code: e.code || 'UNEXPECTED_ERROR', data: e.data || {}, message: e.message };
    }
  };
}

function requireAdmin() {
  const s = ctx.session;
  if (!s) throw new AppError('AUTH_REQUIRED');
  const idleMin = Number(ctx.svc.getSettings().adminIdleMin) || 15;
  if (Date.now() - s.last > idleMin * 60000) { ctx.session = null; throw new AppError('SESSION_EXPIRED'); }
  s.last = Date.now();
  return s.admin;
}

function pub(channel, fn) { ipcMain.handle(channel, wrap(fn)); }
function adm(channel, fn) { ipcMain.handle(channel, wrap((e, ...args) => fn(requireAdmin(), ...args))); }

async function saveDialog(defaultName, filters) {
  if (process.env.RASD_TEST_SAVE_DIR) return path.join(process.env.RASD_TEST_SAVE_DIR, defaultName);
  const r = await dialog.showSaveDialog(ctx.win, { defaultPath: path.join(app.getPath('documents'), defaultName), filters });
  return r.canceled ? null : r.filePath;
}

function reportWindow(report) {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  const tmp = path.join(app.getPath('temp'), `rasd-report-${Date.now()}.html`);
  fs.writeFileSync(tmp, reportHtml(report), 'utf8');
  return { w, tmp, ready: w.loadFile(tmp) };
}

function decorateReport(report) {
  const s = ctx.svc.getSettings();
  const en = report.rtl === false;
  return {
    ...report,
    org1: en ? s.ministryNameEn : s.ministryName,
    org2: en ? s.schoolNameEn : s.schoolName,
    org3: en ? s.committeeNameEn : s.committeeName,
    logoStart: s.ministryLogo,
    logoEnd: s.schoolLogo,
    landscape: report.landscape ?? report.columns.length > 7,
  };
}

/* ───────────────────────── IPC: public (kiosk) ───────────────────────── */
function registerIpc() {
  pub('app:info', () => ({ version: app.getVersion(), platform: process.platform, isDev, dataDir: app.getPath('userData') }));
  pub('settings:public', () => ctx.svc.getPublicSettings());
  pub('kiosk:lookup', (e, no) => ctx.svc.kioskLookup(no));
  pub('kiosk:checkIn', (e, no) => ctx.svc.checkIn(no));
  pub('kiosk:checkOut', (e, no) => ctx.svc.checkOut(no));
  pub('kiosk:state', () => ({ kiosk: ctx.win ? ctx.win.isKiosk() : false }));
  pub('kiosk:exit', (e, { username, password }) => {
    if (!ctx.svc.verifyAnyAdmin(username, password)) throw new AppError('INVALID_LOGIN');
    ctx.win.setKiosk(false);
    return true;
  });
  pub('app:quit', (e, { username, password }) => {
    if (ctx.win.isKiosk() && !ctx.svc.verifyAnyAdmin(username, password)) throw new AppError('INVALID_LOGIN');
    ctx.allowQuit = true;
    app.quit();
    return true;
  });

  pub('auth:setup', (e, data) => {
    if (ctx.svc.hasAdmins()) throw new AppError('ALREADY_SETUP');
    const admin = ctx.svc.createAdmin(data.admin);
    if (data.settings) ctx.svc.setSettings(data.settings, admin);
    if (data.cycle && data.cycle.name) ctx.svc.createCycle({ ...data.cycle, make_current: true }, admin);
    ctx.session = { admin, last: Date.now() };
    applySystemSettings();
    return admin;
  });
  pub('auth:login', (e, { username, password }) => {
    const admin = ctx.svc.login(username, password);
    ctx.session = { admin, last: Date.now() };
    return admin;
  });
  pub('auth:logout', () => {
    if (ctx.session) ctx.svc.audit(ctx.session.admin, 'admin.logout', 'admin', ctx.session.admin.id, null, null, null);
    ctx.session = null;
    return true;
  });
  pub('auth:session', () => {
    try { return requireAdmin(); } catch (_) { return null; }
  });

  /* ───────────────────────── IPC: admin ───────────────────────── */
  adm('auth:changePassword', (a, { oldPassword, newPassword }) => ctx.svc.changeOwnPassword(a, oldPassword, newPassword));
  adm('admins:list', () => ctx.svc.listAdmins());
  adm('admins:create', (a, d) => ctx.svc.createAdmin(d, a));
  adm('admins:update', (a, id, d) => ctx.svc.updateAdmin(id, d, a));

  adm('settings:get', () => ctx.svc.getSettings());
  adm('settings:set', (a, patch) => { const r = ctx.svc.setSettings(patch, a); applySystemSettings(); return r; });
  adm('settings:pickLogo', async () => {
    const r = await dialog.showOpenDialog(ctx.win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'svg', 'webp'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const f = r.filePaths[0];
    const st = fs.statSync(f);
    if (st.size > 2 * 1024 * 1024) throw new AppError('FILE_TOO_LARGE');
    const ext = path.extname(f).slice(1).toLowerCase();
    const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
    return `data:${mime};base64,${fs.readFileSync(f).toString('base64')}`;
  });

  adm('kiosk:set', (a, on) => { ctx.win.setKiosk(!!on); return ctx.win.isKiosk(); });

  adm('cycles:list', () => ctx.svc.listCycles());
  adm('cycles:get', (a, id) => ({ ...ctx.svc.getCycle(id), participantIds: ctx.svc.cycleParticipantIds(id) }));
  adm('cycles:create', (a, d) => ctx.svc.createCycle(d, a));
  adm('cycles:update', (a, id, d) => ctx.svc.updateCycle(id, d, a));
  adm('cycles:setCurrent', (a, id) => ctx.svc.setCurrentCycle(id, a));
  adm('cycles:archive', (a, id, archived) => ctx.svc.archiveCycle(id, archived, a));
  adm('cycles:delete', (a, id, reason) => ctx.svc.deleteCycle(id, reason, a));
  adm('cycles:setParticipants', (a, id, ids) => ctx.svc.setParticipants(id, ids, a));

  adm('teachers:list', (a, q) => ctx.svc.listTeachers(q || {}));
  adm('teachers:create', (a, d, opts) => ctx.svc.createTeacher(d, a, opts));
  adm('teachers:update', (a, id, d) => ctx.svc.updateTeacher(id, d, a));
  adm('teachers:setActive', (a, id, active, reason) => ctx.svc.setTeacherActive(id, active, reason, a));
  adm('teachers:delete', (a, id, reason) => ctx.svc.deleteTeacher(id, reason, a));
  adm('teachers:template', async (a, lang) => {
    const f = await saveDialog(lang === 'en' ? 'RASD-teachers-template.xlsx' : 'نموذج-بيانات-المعلمين.xlsx', [{ name: 'Excel', extensions: ['xlsx'] }]);
    if (!f) return null;
    await writeTemplate(f, lang);
    if (!process.env.RASD_TEST_SAVE_DIR) shell.showItemInFolder(f);
    return f;
  });
  adm('teachers:importPick', async () => {
    const r = await dialog.showOpenDialog(ctx.win, { properties: ['openFile'], filters: [{ name: 'Excel / CSV', extensions: ['xlsx', 'xlsm', 'csv'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const rows = await readTeachersFile(r.filePaths[0]);
    return { file: path.basename(r.filePaths[0]), ...ctx.svc.previewImport(rows), raw: rows };
  });
  adm('teachers:importCommit', (a, rows, opts) => ctx.svc.commitImport(rows, opts, a));

  adm('attendance:list', (a, q) => ctx.svc.listAttendance(q || {}));
  adm('attendance:add', (a, d, reason) => ctx.svc.addRecord(d, reason, a));
  adm('attendance:update', (a, id, d, reason) => ctx.svc.updateRecord(id, d, reason, a));
  adm('attendance:delete', (a, id, reason) => ctx.svc.deleteRecord(id, reason, a));
  adm('attendance:bulkClose', (a, d, reason) => ctx.svc.bulkClose(d, reason, a));
  adm('attendance:presentNow', () => ctx.svc.presentNow());
  adm('kioskEvents:list', (a, q) => ctx.svc.listKioskEvents(q || {}));
  adm('kioskEvents:resolve', (a, ids) => ctx.svc.resolveKioskEvents(ids));

  adm('stats:dashboard', (a, q) => ctx.svc.dashboard(q || {}));
  adm('stats:daily', (a, q) => { const r = ctx.svc.dailySummary(q || {}); return { cycle: r.cycle, rows: r.rows, workdays: r.workdays, from: r.from, to: r.to }; });
  adm('stats:totals', (a, q) => { const r = ctx.svc.teacherTotals(q || {}); return { cycle: r.cycle, rows: r.totals, workdays: r.workdays, from: r.from, to: r.to }; });
  adm('stats:groups', (a, by, q) => ctx.svc.groupTotals(by, q || {}));
  adm('stats:filterOptions', (a, cycleId) => ctx.svc.filterOptions(cycleId));

  adm('audit:list', (a, q) => ctx.svc.listAudit(q || {}));

  adm('export:excel', async (a, report) => {
    const f = await saveDialog(`${report.fileName || 'RASD-report'}.xlsx`, [{ name: 'Excel', extensions: ['xlsx'] }]);
    if (!f) return null;
    const s = ctx.svc.getSettings();
    await writeReport(f, { ...report, org: report.rtl === false ? `${s.schoolNameEn} — ${s.committeeNameEn}` : `${s.schoolName} — ${s.committeeName}` });
    ctx.svc.audit(a, 'report.export_excel', 'report', null, null, { title: report.title }, null);
    if (!process.env.RASD_TEST_SAVE_DIR) shell.showItemInFolder(f);
    return f;
  });
  adm('export:pdf', async (a, report) => {
    const f = await saveDialog(`${report.fileName || 'RASD-report'}.pdf`, [{ name: 'PDF', extensions: ['pdf'] }]);
    if (!f) return null;
    const rep = decorateReport(report);
    const { w, tmp, ready } = reportWindow(rep);
    try {
      await ready;
      const pdf = await w.webContents.printToPDF({
        pageSize: 'A4', landscape: rep.landscape, printBackground: true, displayHeaderFooter: true,
        headerTemplate: '<div></div>', footerTemplate: footerTemplate(`${rep.org2} — ${T.nowStr()}`, rep.rtl !== false),
        margins: { top: 0.4, bottom: 0.6, left: 0.35, right: 0.35 },
      });
      fs.writeFileSync(f, pdf);
    } finally { w.destroy(); fs.rmSync(tmp, { force: true }); }
    ctx.svc.audit(a, 'report.export_pdf', 'report', null, null, { title: report.title }, null);
    if (!process.env.RASD_TEST_SAVE_DIR) shell.openPath(f);
    return f;
  });
  adm('export:print', async (a, report) => {
    const rep = decorateReport(report);
    const { w, tmp, ready } = reportWindow(rep);
    await ready;
    return new Promise((resolve) => {
      w.webContents.print({ silent: false, printBackground: true, landscape: rep.landscape }, (success, reason) => {
        w.destroy(); fs.rmSync(tmp, { force: true });
        resolve({ success, reason });
      });
    });
  });

  adm('backup:list', () => ({ list: ctx.backups.list(), dir: ctx.backups.dir }));
  adm('backup:create', (a) => { const r = ctx.backups.create('manual'); ctx.svc.audit(a, 'backup.create', 'system', null, null, r, null); return r; });
  adm('backup:openFolder', () => { shell.openPath(ctx.backups.dir); return true; });
  adm('backup:restoreLocal', async (a, name, password) => {
    if (!ctx.svc.verifyAdminPassword(a.id, password)) throw new AppError('WRONG_PASSWORD');
    const raw = await ctx.backups.readLocal(name);
    await replaceDatabase(raw, a, `restore ${name}`);
    return true;
  });
  adm('backup:exportPortable', async (a, password) => {
    const d = T.today().replace(/-/g, '');
    const f = await saveDialog(`RASD-backup-${d}.rasd`, [{ name: 'RASD Backup', extensions: ['rasd'] }]);
    if (!f) return null;
    ctx.backups.exportPortable(f, password);
    ctx.svc.audit(a, 'backup.export', 'system', null, null, { file: path.basename(f) }, null);
    if (!process.env.RASD_TEST_SAVE_DIR) shell.showItemInFolder(f);
    return f;
  });
  adm('backup:importPortable', async (a, password, adminPassword) => {
    if (!ctx.svc.verifyAdminPassword(a.id, adminPassword)) throw new AppError('WRONG_PASSWORD');
    const r = await dialog.showOpenDialog(ctx.win, { properties: ['openFile'], filters: [{ name: 'RASD Backup', extensions: ['rasd', 'rbk', 'db'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const raw = await ctx.backups.readPortable(r.filePaths[0], password);
    await replaceDatabase(raw, a, `import ${path.basename(r.filePaths[0])}`);
    return true;
  });
}

/* ───────────────────────── lifecycle ───────────────────────── */
app.on('second-instance', () => {
  if (ctx.win) { if (ctx.win.isMinimized()) ctx.win.restore(); ctx.win.focus(); }
});

app.whenReady().then(async () => {
  try {
    await openDatabase();
  } catch (e) {
    dialog.showErrorBox('RASD', `تعذر فتح قاعدة البيانات\nCould not open the database.\n\n${e.message}`);
    app.exit(1);
    return;
  }
  ctx.svc.markStaleIncomplete();
  registerIpc();
  applySystemSettings();
  runAutoBackup(false);
  startTimers();
  createWindow();
  // Ctrl+Shift+Q: request to exit kiosk mode (asks for admin credentials in the UI)
  globalShortcut.register('CommandOrControl+Shift+Q', () => { if (ctx.win) ctx.win.webContents.send('kiosk:exit-request'); });
});

app.on('will-quit', () => { globalShortcut.unregisterAll(); });

app.on('before-quit', () => {
  ctx.timers.forEach(clearInterval);
  try {
    if (ctx.store) {
      ctx.backups.create('exit');
      ctx.backups.prune(Number(ctx.svc.getSettings().backupKeep) || 30);
      ctx.store.close();
      ctx.store = null;
    }
  } catch (e) { console.error(e); }
});

app.on('window-all-closed', () => app.quit());
