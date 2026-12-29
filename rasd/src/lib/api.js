// All data goes through the server (/api/call): the hosted cloud API, or the desktop app's local server.
// VITE_API_BASE: the API host when the pages are served from elsewhere (GitHub Pages + Supabase).
export const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
const TOKEN_KEY = 'rasd.token';
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch (_) { return null; } };
export const setToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (_) { /* ignore */ } };

export async function api(channel, ...args) {
  let res;
  try {
    const r = await fetch(`${API_BASE}/api/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
      body: JSON.stringify({ channel, args }),
    });
    res = await r.json();
  } catch (_) {
    res = { ok: false, code: 'SERVER_UNREACHABLE' };
  }
  if (res && res.ok) {
    const d = res.data;
    if (d && d.downloadUrl) downloadUrl(d.downloadUrl, d.name);
    if (d && d.download) downloadBase64(d.download);
    if (!READ_ONLY.test(channel)) notifyChange();
    return d;
  }
  const err = new Error((res && res.code) || 'UNEXPECTED_ERROR');
  err.code = (res && res.code) || 'UNEXPECTED_ERROR';
  err.data = (res && res.data) || {};
  throw err;
}

const READ_ONLY = /^(app:info|settings:(public|get)|kiosk:lookup|auth:(verify|session)|network:info|admins:list|cycles:(list|get)|work:get|teachers:(list|template)|attendance:(list|presentNow)|absence:(day|list)|late:day|stats:|export:|backup:(list|exportPortable))/;
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
function notifyChange() { listeners.forEach((fn) => { try { fn(); } catch (_) { /* ignore */ } }); }

function downloadBase64({ name, mime, base64 }) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: mime || 'application/octet-stream' }));
  downloadUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function downloadUrl(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name || '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Print an HTML document through a hidden iframe (works in the desktop app and browsers). */
export function printHtml(html) {
  return new Promise((resolve) => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    f.srcdoc = html;
    f.onload = () => {
      setTimeout(() => {
        try { f.contentWindow.focus(); f.contentWindow.print(); } catch (_) { /* ignore */ }
        setTimeout(() => { f.remove(); resolve(); }, 1000);
      }, 400);
    };
    document.body.appendChild(f);
  });
}

/** Ask the user for a file and return { name, base64, dataUrl, size }. */
export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept || '';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        resolve({ name: file.name, size: file.size, dataUrl, base64: dataUrl.split(',')[1] || '' });
      };
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

export const native = () => (typeof window !== 'undefined' ? window.rasdNative : null);

export async function setFullscreen(on) {
  const n = native();
  if (n) return n.setKiosk(on);
  try {
    if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    if (!on && document.fullscreenElement) await document.exitFullscreen();
  } catch (_) { /* ignore */ }
  return !!document.fullscreenElement;
}
