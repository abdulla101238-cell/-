'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Menu, globalShortcut, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Store } = require('./lib/db');
const { Rasd } = require('./lib/services');
const { BackupManager } = require('./lib/backup');
const { createHandlers } = require('./lib/handlers');
const { createServer } = require('./lib/server');
const { footerTemplate } = require('./lib/printing');

const isDev = !!process.env.VITE_DEV_SERVER_URL;
// The data folder keeps its original name (%APPDATA%\\RASD) so existing data survives the rename.
if (process.env.RASD_DATA_DIR) app.setPath('userData', process.env.RASD_DATA_DIR);
else app.setPath('userData', path.join(app.getPath('appData'), 'RASD'));
app.setAppUserModelId('bh.edu.alhidd.rasd');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const ctx = {
  win: null, store: null, svc: null, backups: null, key: null, timers: [], http: null, allowQuit: false,
  device: null, // this computer's own settings (not shared)
};

/* ───────────────────────── device (per-computer) configuration ───────────────────────── */
const deviceFile = () => path.join(app.getPath('userData'), 'device.json');
const DEVICE_DEFAULTS = { mode: 'server', serverUrl: null, port: 4321, kioskOnStart: false, autoStart: false };
function loadDevice() {
  try { return { ...DEVICE_DEFAULTS, ...JSON.parse(fs.readFileSync(deviceFile(), 'utf8')) }; } catch (_) { return { ...DEVICE_DEFAULTS }; }
}
function saveDevice(patch) {
  ctx.device = { ...ctx.device, ...patch };
  fs.mkdirSync(path.dirname(deviceFile()), { recursive: true });
  fs.writeFileSync(deviceFile(), JSON.stringify(ctx.device, null, 2));
  applyAutoStart();
  return ctx.device;
}
function applyAutoStart() {
  try {
    if (process.platform === 'win32' || process.platform === 'darwin') {
      app.setLoginItemSettings({ openAtLogin: !!ctx.device.autoStart });
    }
  } catch (_) { /* ignore */ }
}

/* ───────────────────────── encryption key + database (server mode) ───────────────────────── */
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
const dbFile = () => path.join(app.getPath('userData'), 'data', 'rasd.db');

async function openDatabase() {
  ctx.key = loadKey();
  ctx.store = await Store.open({ file: dbFile(), key: ctx.key });
  ctx.svc = new Rasd(ctx.store);
  ctx.backups = new BackupManager({ dir: path.join(app.getPath('userData'), 'backups'), key: ctx.key, getStore: () => ctx.store });
}

async function replaceDatabase(rawBytes, actor, reason) {
  ctx.backups.create('prerestore');
  ctx.store.close();
  const s = await Store.fromBytes(rawBytes);
  s.file = dbFile();
  s.key = ctx.key;
  s.persist();
  ctx.store = s;
  ctx.svc = new Rasd(ctx.store);
  ctx.svc.audit(actor ? { id: null, full_name: actor.full_name } : null, 'backup.restore', 'system', null, null, null, reason);
}

function runAutoBackup() {
  try {
    const s = ctx.svc.getSettings();
    const hours = Number(s.autoBackupHours) || 0;
    if (!hours) return;
    const last = ctx.backups.lastAutoTime();
    if (!last || (Date.now() - last.getTime()) / 3600000 >= hours) {
      ctx.backups.create('auto');
      ctx.backups.prune(Number(s.backupKeep) || 30);
    }
  } catch (e) { console.error('auto backup failed', e); }
}

/** Render HTML to PDF in a hidden window (server machine only). */
async function renderPdf(html, { landscape, footer, rtl }) {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  const tmp = path.join(app.getPath('temp'), `rasd-report-${Date.now()}-${Math.random().toString(16).slice(2)}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  try {
    await w.loadFile(tmp);
    return await w.webContents.printToPDF({
      pageSize: 'A4', landscape: !!landscape, printBackground: true, displayHeaderFooter: true,
      headerTemplate: '<div></div>', footerTemplate: footerTemplate(footer || '', rtl),
      margins: { top: 0.4, bottom: 0.6, left: 0.35, right: 0.35 },
    });
  } finally { w.destroy(); fs.rmSync(tmp, { force: true }); }
}

async function startServer() {
  await openDatabase();
  ctx.svc.markStaleIncomplete();
  const letterheadPath = path.join(__dirname, 'assets', 'letterhead.jpg');
  const letterhead = `data:image/jpeg;base64,${fs.readFileSync(letterheadPath).toString('base64')}`;
  const hctx = {
    get svc() { return ctx.svc; }, get backups() { return ctx.backups; },
    port: ctx.device.port, dataDir: app.getPath('userData'), renderPdf, replaceDatabase,
    letterhead: () => letterhead, clientCount: () => (ctx.http ? ctx.http.clientCount() : 0),
  };
  const handlers = createHandlers(hctx);
  handlers.__svc = () => ctx.svc;
  ctx.http = createServer({
    handlers,
    distDir: path.join(__dirname, '..', 'dist'),
    fontsDir: path.join(__dirname, 'assets', 'fonts'),
    letterheadPath,
    onError: (e) => console.error(e),
  });
  await ctx.http.listen(ctx.device.port);
  runAutoBackup();
  ctx.timers.push(setInterval(() => {
    try { if (ctx.svc.markStaleIncomplete()) ctx.http.broadcast('auto'); } catch (_) { /* ignore */ }
  }, 60 * 1000));
  ctx.timers.push(setInterval(runAutoBackup, 10 * 60 * 1000));
}

/* ───────────────────────── window ───────────────────────── */
function appUrl() {
  if (ctx.device.mode === 'client' && ctx.device.serverUrl) return ctx.device.serverUrl.replace(/\/$/, '') + '/';
  if (isDev) return process.env.VITE_DEV_SERVER_URL;
  return `http://127.0.0.1:${ctx.device.port}/`;
}

function createWindow() {
  const kiosk = ctx.device.kioskOnStart || process.argv.includes('--kiosk');
  ctx.win = new BrowserWindow({
    width: 1366, height: 860, minWidth: 1024, minHeight: 680, show: false,
    backgroundColor: '#0e1e31', title: 'كنترول الحد | Al Hidd Control',
    icon: path.join(__dirname, 'assets', 'icon.png'), autoHideMenuBar: true, kiosk,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false,
      sandbox: true, spellcheck: false, devTools: isDev,
    },
  });
  Menu.setApplicationMenu(null);
  const base = appUrl();
  const origin = new URL(base).origin;
  ctx.win.once('ready-to-show', () => { ctx.win.show(); if (!kiosk) ctx.win.maximize(); });
  ctx.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ctx.win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(origin) && !url.startsWith('file://')) e.preventDefault();
  });
  ctx.win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (isMain && code !== -3) ctx.win.loadFile(path.join(__dirname, 'offline.html'), { query: { url: base } });
  });
  ctx.win.on('close', (e) => {
    if (ctx.win.isKiosk() && !ctx.allowQuit) {
      e.preventDefault();
      ctx.win.webContents.send('kiosk:exit-request');
    }
  });
  ctx.win.loadURL(base);
}

/* ───────────────────────── native bridge (this window only) ───────────────────────── */
function registerNative() {
  ipcMain.handle('native:getKiosk', () => ctx.win.isKiosk());
  ipcMain.handle('native:setKiosk', (e, on) => { ctx.win.setKiosk(!!on); return ctx.win.isKiosk(); });
  ipcMain.handle('native:quit', () => { ctx.allowQuit = true; app.quit(); return true; });
  ipcMain.handle('native:getDevice', () => ({ ...ctx.device, isServer: ctx.device.mode !== 'client' }));
  ipcMain.handle('native:setDevice', (e, patch) => {
    const allowed = {};
    for (const k of ['kioskOnStart', 'autoStart']) if (k in (patch || {})) allowed[k] = !!patch[k];
    return saveDevice(allowed);
  });
  ipcMain.handle('native:connect', async (e, rawUrl) => {
    let url = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
    const u = new URL(url);
    if (!u.port) u.port = '4321';
    const target = u.origin;
    const r = await net.fetch(`${target}/api/ping`).then((x) => x.json()).catch(() => null);
    if (!r || r.app !== 'RASD') return { ok: false, code: 'SERVER_UNREACHABLE' };
    saveDevice({ mode: 'client', serverUrl: target });
    setTimeout(() => { ctx.allowQuit = true; app.relaunch(); app.exit(0); }, 300);
    return { ok: true };
  });
  ipcMain.handle('native:disconnect', () => {
    saveDevice({ mode: 'server', serverUrl: null });
    setTimeout(() => { ctx.allowQuit = true; app.relaunch(); app.exit(0); }, 300);
    return { ok: true };
  });
  ipcMain.handle('native:retry', () => { ctx.win.loadURL(appUrl()); return true; });
  ipcMain.handle('native:openDataFolder', () => { shell.openPath(app.getPath('userData')); return true; });
}

/* ───────────────────────── lifecycle ───────────────────────── */
app.on('second-instance', () => {
  if (ctx.win) { if (ctx.win.isMinimized()) ctx.win.restore(); ctx.win.focus(); }
});

// Downloads (exported reports, templates, backups): ask where to save.
app.on('session-created', (session) => {
  session.on('will-download', (event, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('documents'), item.getFilename()) });
    if (process.env.RASD_TEST_SAVE_DIR) item.setSavePath(path.join(process.env.RASD_TEST_SAVE_DIR, item.getFilename()));
    item.once('done', (e, state) => { if (state === 'completed' && !process.env.RASD_TEST_SAVE_DIR) shell.showItemInFolder(item.getSavePath()); });
  });
});

app.whenReady().then(async () => {
  ctx.device = loadDevice();
  applyAutoStart();
  registerNative();
  if (ctx.device.mode !== 'client') {
    try {
      await startServer();
    } catch (e) {
      const portBusy = e && e.code === 'EADDRINUSE';
      dialog.showErrorBox('كنترول الحد', portBusy
        ? `المنفذ ${ctx.device.port} مستخدم من برنامج آخر.\nPort ${ctx.device.port} is already in use.`
        : `تعذر تشغيل قاعدة البيانات\nCould not start the database.\n\n${e.message}`);
      app.exit(1);
      return;
    }
  }
  createWindow();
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
