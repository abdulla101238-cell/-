'use strict';
/*
 * Cloud server for the hosted version (Netlify Functions + Netlify Blobs).
 *
 * The whole system state is one encrypted SQLite file stored as a single blob.
 * Every request loads the latest state (cached per instance by ETag), runs the
 * same handlers as the desktop app, and saves with a conditional write
 * (onlyIfMatch). If another device saved first, the request is replayed on the
 * fresh state, so concurrent writes from several devices are never lost.
 */
try { process.env.TZ = process.env.APP_TZ || 'Asia/Bahrain'; } catch (_) { /* read-only env (edge runtime): the host entry handles the time zone */ }

const T = require('./time');
const { Store } = require('./db');
const { Rasd, AppError } = require('./services');
const { createHandlers } = require('./handlers');
const { BackupManager } = require('./backup');
const { encrypt, decrypt, isEncrypted } = require('./crypto');
const LETTERHEAD = require('./letterhead-data');

const STATE_KEY = 'state.db';
// Store name can be changed (e.g. for a test copy) with the STORE_NAME environment variable.
const STORE = process.env.STORE_NAME || 'alhidd-control';
const MAX_ATTEMPTS = 6;

let cache = null; // { etag, store, svc }
let lastStaleCheck = 0;
let lastAutoCheck = 0;

function dbKey() {
  const hex = globalThis.__RASD_DB_KEY__ || process.env.RASD_DB_KEY || '';
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('RASD_DB_KEY must be 64 hex characters');
  return Buffer.from(hex, 'hex');
}

/* ---------------- backups stored as blobs ---------------- */
class CloudBackups {
  constructor(blobs, key, getStore) { this.blobs = blobs; this.key = key; this.getStore = getStore; this.dir = ''; }

  async list() {
    const { blobs } = await this.blobs.list();
    const out = [];
    await Promise.all(blobs.map(async (b) => {
      const m = /^rasd-(\d{8})-(\d{6})-(\w+)\.rbk$/.exec(b.key);
      if (!m) return;
      const meta = await this.blobs.getMetadata(b.key).catch(() => null);
      const d = m[1]; const t = m[2];
      out.push({
        name: b.key,
        size: (meta && meta.metadata && meta.metadata.size) || 0,
        created: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} ${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}`,
        kind: m[3].replace(/\d+$/, ''),
      });
    }));
    return out.sort((a, b) => b.name.localeCompare(a.name));
  }

  async create(kind = 'manual') {
    const raw = this.getStore().exportBytes();
    const d = new Date();
    const stamp = `${T.fmtDate(d).replace(/-/g, '')}-${T.pad(d.getHours())}${T.pad(d.getMinutes())}${T.pad(d.getSeconds())}`;
    const name = `rasd-${stamp}-${kind}.rbk`;
    const data = encrypt(raw, this.key);
    await this.blobs.set(name, data, { metadata: { size: data.length } });
    return { name };
  }

  async prune(keep) {
    const auto = (await this.list()).filter((b) => ['auto', 'prewipe', 'prerestore'].includes(b.kind));
    for (const b of auto.slice(Math.max(1, keep))) await this.blobs.delete(b.name).catch(() => {});
  }

  async lastAutoTime() {
    const b = (await this.list()).find((x) => x.kind === 'auto');
    return b ? T.parseDateTime(b.created) : null;
  }

  async readLocal(name) {
    const buf = await this.blobs.get(String(name), { type: 'arrayBuffer' });
    if (!buf) throw new AppError('NOT_FOUND');
    const b = Buffer.from(buf);
    const raw = isEncrypted(b) ? decrypt(b, this.key) : b;
    await this.validate(raw);
    return raw;
  }
}
for (const m of ['validate', 'portableBuffer', 'readPortableBuffer']) CloudBackups.prototype[m] = BackupManager.prototype[m];

/* ---------------- state load / save ---------------- */
async function loadState(blobs, key) {
  const opts = { type: 'arrayBuffer', consistency: 'strong' };
  if (cache && cache.etag) opts.etag = cache.etag;
  const res = await blobs.getWithMetadata(STATE_KEY, opts);
  if (res === null) {
    if (!cache || cache.etag) cache = fresh(await Store.open({ file: null }), null);
  } else if (!(cache && res.etag === cache.etag && res.data == null)) {
    const raw = decrypt(Buffer.from(res.data), key);
    cache = fresh(await Store.fromBytes(raw), res.etag);
  }
  return cache;
}

function fresh(store, etag) {
  const c = { etag, store, svc: new Rasd(store), changed: !!store.migratedNow };
  store.onChange = () => { c.changed = true; };
  return c;
}

async function saveState(blobs, key) {
  const data = encrypt(cache.store.exportBytes(), key);
  const r = cache.etag
    ? await blobs.set(STATE_KEY, data, { onlyIfMatch: cache.etag })
    : await blobs.set(STATE_KEY, data, { onlyIfNew: true });
  if (!r || !r.modified) return false;
  let etag = r.etag;
  if (!etag) { const m = await blobs.getMetadata(STATE_KEY, { consistency: 'strong' }); etag = m && m.etag; }
  cache.etag = etag;
  cache.changed = false;
  return true;
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

/**
 * @param {Request} req
 * @param {{ getStore: Function }} env  getStore from @netlify/blobs
 */
async function handle(req, env) {
  const url = new URL(req.url);
  const p = url.pathname;
  const origin = globalThis.__PUBLIC_URL__ || process.env.URL || url.origin;
  if (p === '/api/ping') return json({ ok: true, app: 'RASD', store: STORE });

  const blobs = env.getStore({ name: STORE, consistency: 'strong' });
  if (p === '/api/version') {
    const m = await blobs.getMetadata(STATE_KEY, { consistency: 'strong' });
    return json({ ok: true, v: m ? m.etag : null });
  }
  if (p !== '/api/call' || req.method !== 'POST') return json({ ok: false, code: 'NOT_FOUND' }, 404);

  let body;
  try { body = await req.json(); } catch (_) { return json({ ok: false, code: 'BAD_REQUEST' }, 400); }
  const channel = body.channel;
  const args = Array.isArray(body.args) ? body.args : [];
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || null;

  let key;
  try { key = dbKey(); } catch (e) { console.error(e.message); return json({ ok: false, code: 'SERVER_NOT_CONFIGURED' }); }
  const backups = new CloudBackups(env.getStore({ name: `${STORE}-backups`, consistency: 'strong' }), key, () => cache.store);

  const ctx = {
    svc: null, backups, port: null, dataDir: '', clientCount: () => null,
    publicUrl: () => origin,
    letterhead: () => LETTERHEAD,
    renderPdf: null,
    replaceDatabase: async (raw, actor, reason) => {
      await backups.create('prerestore');
      const s = await Store.fromBytes(raw);
      const etag = cache.etag;
      cache = fresh(s, etag);
      cache.changed = true;
      ctx.svc = cache.svc;
      ctx.svc.audit(actor ? { id: null, full_name: actor.full_name } : null, 'backup.restore', 'system', null, null, null, reason);
    },
  };
  const handlers = createHandlers(ctx);
  const h = handlers[channel];
  if (!h) return json({ ok: false, code: 'UNKNOWN_CHANNEL', data: {} });

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    try {
      await loadState(blobs, key);
    } catch (e) {
      console.error('load failed', e);
      return json({ ok: false, code: 'UNEXPECTED_ERROR', data: { detail: `load: ${e.message}` } });
    }
    ctx.svc = cache.svc;
    const now = Date.now();
    if (now - lastStaleCheck > 60000) {
      lastStaleCheck = now;
      try { cache.svc.markStaleIncomplete(); } catch (_) { /* ignore */ }
    }
    let data;
    try {
      const meta = { token, admin: null };
      if (h.admin) meta.admin = cache.svc.sessionAdmin(token);
      data = await h.fn(args, meta);
    } catch (e) {
      cache = null; // discard any partial in-memory change; the next request reloads the saved state
      if (!(e instanceof AppError) && !e.code) console.error(channel, e);
      return json({ ok: false, code: e.code || 'UNEXPECTED_ERROR', data: e.data || (e.code ? {} : { detail: e.message }) });
    }
    if (cache.changed) {
      let saved = false;
      try { saved = await saveState(blobs, key); } catch (e) { console.error('save failed', e); cache = null; return json({ ok: false, code: 'UNEXPECTED_ERROR', data: { detail: `save: ${e.message}` } }); }
      if (!saved) { cache = null; continue; } // someone else saved first: replay on fresh state
      await autoBackup(backups).catch((e) => console.error('auto backup', e));
    }
    if (data && data.__file) {
      data = { download: { name: data.__file.name, mime: data.__file.mime, base64: Buffer.from(data.__file.buffer).toString('base64') } };
    }
    return json({ ok: true, data });
  }
  return json({ ok: false, code: 'BUSY_RETRY', data: {} });
}

async function autoBackup(backups) {
  const now = Date.now();
  if (now - lastAutoCheck < 15 * 60000) return;
  lastAutoCheck = now;
  const s = cache.svc.getSettings();
  const hours = Number(s.autoBackupHours) || 0;
  if (!hours) return;
  const last = await backups.lastAutoTime();
  if (!last || now - last.getTime() >= hours * 3600000) {
    await backups.create('auto');
    await backups.prune(Number(s.backupKeep) || 30);
  }
}

module.exports = { handle, _reset: () => { cache = null; lastStaleCheck = 0; lastAutoCheck = 0; } };
