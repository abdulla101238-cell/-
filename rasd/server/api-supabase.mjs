// Hosted API for كنترول الحد on Supabase Edge Functions (Deno) — the alternative to Netlify.
// Bundled into cloud-build/api-supabase.mjs by scripts/build-api-supabase.mjs. The deployed
// edge function only imports that bundle. Storage: the rasd_* SQL functions (see the
// rasd_storage migration), reached through PostgREST with the service-role key.
import wasm from 'sql.js/dist/sql-wasm.wasm';
import cloud from '../electron/lib/cloud.js';
import { Store } from '../electron/lib/db.js';
import { encrypt, decryptWithPassword } from '../electron/lib/crypto.js';

globalThis.__SQL_WASM__ = wasm;

// The runtime clock is UTC; the system works in Bahrain wall-clock time (UTC+3, no DST).
// Shift the clock so local-time getters give Bahrain time (same as TZ=Asia/Bahrain on Node).
if (new Date().getTimezoneOffset() === 0) {
  const OFFSET = 3 * 3600 * 1000;
  const Real = Date;
  class BahrainDate extends Real {
    constructor(...a) { if (a.length === 0) super(Real.now() + OFFSET); else super(...a); }
    static now() { return Real.now() + OFFSET; }
  }
  globalThis.Date = BahrainDate;
}

const env = (k) => (globalThis.Deno ? Deno.env.get(k) : process.env[k]);
const SB_URL = () => env('SUPABASE_URL');
const SB_KEY = () => env('SUPABASE_SERVICE_ROLE_KEY');
const PUBLIC_URL = 'https://abdulla101238-cell.github.io/-/';

async function rpc(fn, args) {
  const r = await fetch(`${SB_URL()}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SB_KEY(), Authorization: `Bearer ${SB_KEY()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`storage ${fn}: ${r.status} ${txt.slice(0, 200)}`);
  return txt ? JSON.parse(txt) : null;
}

const toB64 = (data) => Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data).toString('base64');
const toAB = (b64) => { const b = Buffer.from(b64, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

/** The subset of the @netlify/blobs store API used by cloud.js, kept in Postgres. */
function getStore({ name }) {
  return {
    async getWithMetadata(key, opts = {}) {
      const rows = await rpc('rasd_get', { p_store: name, p_key: key, p_etag: opts.etag || null });
      if (!rows || !rows.length) return null;
      const x = rows[0];
      return { etag: x.etag, metadata: x.metadata || {}, data: x.data == null ? null : toAB(x.data) };
    },
    async get(key) {
      const rows = await rpc('rasd_get', { p_store: name, p_key: key, p_etag: null });
      return rows && rows.length ? toAB(rows[0].data) : null;
    },
    async getMetadata(key) {
      const rows = await rpc('rasd_meta', { p_store: name, p_key: key });
      return rows && rows.length ? { etag: rows[0].etag, metadata: rows[0].metadata || {} } : null;
    },
    async set(key, data, opts = {}) {
      const etag = await rpc('rasd_set', {
        p_store: name, p_key: key, p_data: toB64(data), p_metadata: opts.metadata || null,
        p_if_match: opts.onlyIfMatch || null, p_if_new: !!opts.onlyIfNew,
      });
      return { modified: !!etag, etag: etag || undefined };
    },
    async list() {
      const rows = await rpc('rasd_list', { p_store: name });
      return { blobs: (rows || []).map((x) => ({ key: x.key, etag: x.etag })) };
    },
    async delete(key) { await rpc('rasd_delete', { p_store: name, p_key: key }); },
  };
}

let keyLoaded = false;
async function ensureKey() {
  if (keyLoaded || /^[0-9a-f]{64}$/i.test(env('RASD_DB_KEY') || '')) { keyLoaded = true; return; }
  const k = await rpc('rasd_secret', { p_name: 'db_key' });
  if (!k) throw new Error('db key missing');
  globalThis.__RASD_DB_KEY__ = k;
  keyLoaded = true;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-migrate-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const withCors = (res) => { const h = new Headers(res.headers); for (const [k, v] of Object.entries(CORS)) h.set(k, v); return new Response(res.body, { status: res.status, headers: h }); };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Copy the live data of another copy of the system (the Netlify site) into this one. */
async function migrate(req) {
  const secret = await rpc('rasd_secret', { p_name: 'migrate' });
  if (!secret || req.headers.get('x-migrate-secret') !== secret) return json({ ok: false, code: 'FORBIDDEN' }, 403);
  const { from, token } = await req.json();
  const pw = crypto.randomUUID();
  const r = await fetch(`${String(from).replace(/\/$/, '')}/api/call`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ channel: 'backup:exportPortable', args: [pw] }),
  }).then((x) => x.json());
  if (!r.ok) return json({ ok: false, code: 'SOURCE_ERROR', data: r });
  const raw = decryptWithPassword(Buffer.from(r.data.download.base64, 'base64'), pw);
  const store = await Store.fromBytes(raw); // validates the file
  const teachers = store.all('SELECT COUNT(*) AS n FROM teachers')[0].n;
  const records = store.all('SELECT COUNT(*) AS n FROM attendance')[0].n;
  const blobs = getStore({ name: env('STORE_NAME') || 'alhidd-control' });
  const old = await blobs.get('state.db');
  if (old) await getStore({ name: `${env('STORE_NAME') || 'alhidd-control'}-backups` }).set(`rasd-premigrate-${Date.now()}.bin`, old);
  await blobs.set('state.db', encrypt(raw, Buffer.from(globalThis.__RASD_DB_KEY__ || env('RASD_DB_KEY'), 'hex')));
  cloud._reset();
  return json({ ok: true, teachers, records, bytes: raw.length });
}

// One isolate serves several requests at once, but cloud.js keeps one in-memory state per
// instance (as on Netlify, where an instance handles one request at a time): run them in turn.
let queue = Promise.resolve();
const serial = (fn) => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

export async function handler(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    globalThis.__PUBLIC_URL__ = env('URL') || PUBLIC_URL.replace(/\/$/, '');
    await ensureKey();
    const u = new URL(req.url);
    let p = u.pathname.replace(/^\/functions\/v1/, '');
    if (!p.startsWith('/api')) p = `/api${p}`;
    if (p === '/api/migrate' && req.method === 'POST') return withCors(await serial(() => migrate(req)));
    const fixed = new Request(`${u.origin}${p}${u.search}`, { method: req.method, headers: req.headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer() });
    return withCors(await serial(() => cloud.handle(fixed, { getStore })));
  } catch (e) {
    console.error(e);
    return withCors(json({ ok: false, code: 'UNEXPECTED_ERROR', data: { detail: e.message } }));
  }
}

export default handler;
