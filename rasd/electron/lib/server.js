'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AppError } = require('./services');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
};
const MAX_BODY = 40 * 1024 * 1024;

/**
 * Local-network server: serves the web app (dist/) and the JSON API, and pushes "change"
 * notifications to every connected device over Server-Sent Events.
 */
function createServer({ handlers, distDir, fontsDir, letterheadPath, onError }) {
  const clients = new Set();
  const downloads = new Map(); // id -> { name, mime, buffer, expires }

  let version = 0;
  const broadcast = (channel) => {
    version += 1;
    const msg = `event: change\ndata: ${JSON.stringify({ channel, at: Date.now() })}\n\n`;
    for (const res of clients) { try { res.write(msg); } catch (_) { /* ignore */ } }
  };
  setInterval(() => {
    for (const res of clients) { try { res.write(': ping\n\n'); } catch (_) { /* ignore */ } }
    const now = Date.now();
    for (const [id, d] of downloads) if (d.expires < now) downloads.delete(id);
  }, 25000).unref();

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
    res.end(body);
  };
  const json = (res, obj) => send(res, 200, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8' });

  const serveFile = (res, file, cache) => {
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not found');
      send(res, 200, data, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': cache ? 'public, max-age=31536000, immutable' : 'no-cache',
        'Access-Control-Allow-Origin': '*',
      });
    });
  };

  async function handleCall(req, res) {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) req.destroy(); else chunks.push(c); });
    req.on('end', async () => {
      let channel;
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        channel = body.channel;
        const args = Array.isArray(body.args) ? body.args : [];
        const h = handlers[channel];
        if (!h) throw new AppError('UNKNOWN_CHANNEL');
        const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || null;
        const meta = { token, admin: null };
        if (h.admin) meta.admin = handlers.__svc().sessionAdmin(token);
        let data = await h.fn(args, meta);
        if (data && data.__file) {
          const id = crypto.randomBytes(16).toString('hex');
          downloads.set(id, { ...data.__file, expires: Date.now() + 10 * 60000 });
          data = { downloadUrl: `/api/download/${id}`, name: data.__file.name };
        }
        json(res, { ok: true, data });
        if (!h.read) broadcast(channel);
      } catch (e) {
        if (!(e instanceof AppError) && !e.code && onError) onError(e);
        json(res, { ok: false, code: e.code || 'UNEXPECTED_ERROR', data: e.data || {} });
      }
    });
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname);
    if (req.method === 'POST' && p === '/api/call') return handleCall(req, res);
    if (p === '/api/ping') return json(res, { ok: true, app: 'RASD' });
    if (p === '/api/version') return json(res, { ok: true, v: version });
    if (p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 3000\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return undefined;
    }
    if (p.startsWith('/api/download/')) {
      const d = downloads.get(p.split('/').pop());
      if (!d) return send(res, 404, 'Expired');
      return send(res, 200, d.buffer, {
        'Content-Type': d.mime,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}`,
      });
    }
    if (p.startsWith('/report-assets/fonts/')) return serveFile(res, path.join(fontsDir, path.basename(p)), true);
    if (p === '/report-assets/letterhead.jpg' && letterheadPath) return serveFile(res, letterheadPath, false);
    // static web app with SPA fallback
    const rel = path.normalize(p).replace(/^([/\\])+/, '');
    const file = path.join(distDir, rel);
    if (rel && file.startsWith(distDir) && fs.existsSync(file) && fs.statSync(file).isFile()) return serveFile(res, file, rel.startsWith('assets'));
    return serveFile(res, path.join(distDir, 'index.html'), false);
  });

  return {
    server,
    broadcast,
    clientCount: () => clients.size,
    listen: (port, host = '0.0.0.0') => new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => resolve());
    }),
  };
}

module.exports = { createServer };
