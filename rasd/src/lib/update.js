// Detects that a newer version of the system was published (the main script file name changes on every build).
const assetOf = (src) => { const m = /assets\/index-[\w-]+\.js/.exec(src || ''); return m ? m[0] : null; };
const loaded = () => assetOf([...document.querySelectorAll('script[type=module]')].map((s) => s.getAttribute('src')).find((s) => assetOf(s)));

export async function newVersionAvailable() {
  const cur = loaded();
  if (!cur) return false; // development server
  try {
    const r = await fetch(`./?_=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const next = assetOf(await r.text());
    return !!next && next !== cur;
  } catch (_) { return false; }
}

/** Reload the newest version (clears any caches first). */
export async function reloadLatest() {
  try {
    if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) { try { await r.update(); } catch (_) { /* ignore */ } }
    if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
  } catch (_) { /* ignore */ }
  const u = new URL(location.href);
  u.searchParams.set('v', Date.now().toString(36));
  location.replace(u.toString());
}

/** Check every `ms` and when the tab becomes visible again; calls onNew() once a new version is found. */
export function watchForUpdates(onNew, ms = 60000) {
  let found = false;
  const check = async () => { if (!found && await newVersionAvailable()) { found = true; onNew(); } };
  const i = setInterval(check, ms);
  const vis = () => { if (document.visibilityState === 'visible') check(); };
  document.addEventListener('visibilitychange', vis);
  return () => { clearInterval(i); document.removeEventListener('visibilitychange', vis); };
}
