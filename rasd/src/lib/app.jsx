import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setToken, onChange, API_BASE } from './api';
import { translate } from './i18n';

const Ctx = createContext(null);
const PREF_KEY = 'rasd.prefs';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch (_) { return {}; } };

export function AppProvider({ children }) {
  const [pub, setPub] = useState(null);
  const [admin, setAdminState] = useState(null);
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState(loadPrefs().lang || 'ar');
  const [theme, setThemeState] = useState(loadPrefs().theme || 'light');
  const [toasts, setToasts] = useState([]);
  const [version, setVersion] = useState(0); // bumps whenever any device changes data
  const [online, setOnline] = useState(true);
  const tid = useRef(0);

  const refreshPublic = useCallback(async () => {
    try { const p = await api('settings:public'); setPub(p); setOnline(true); return p; } catch (e) { if (e.code === 'SERVER_UNREACHABLE') setOnline(false); return null; }
  }, []);

  useEffect(() => {
    (async () => {
      const p = await refreshPublic();
      const prefs = loadPrefs();
      if (p && !prefs.lang) setLangState(p.language || 'ar');
      if (p && !prefs.theme) setThemeState(p.theme || 'light');
      try { setAdminState(await api('auth:session')); } catch (_) { /* offline */ }
      setReady(true);
    })();
  }, [refreshPublic]);

  // live updates from every connected device
  // Live updates: this device refreshes right after its own changes; changes made on
  // other devices are picked up by checking the data version every few seconds.
  useEffect(() => onChange(() => setVersion((v) => v + 1)), []);
  useEffect(() => {
    let last = null; let stop = false; let timer;
    const tick = async () => {
      if (!document.hidden) {
        try {
          const r = await fetch(`${API_BASE}/api/version`, { cache: 'no-store' }).then((x) => x.json());
          setOnline(true);
          if (last !== null && r.v !== last) setVersion((v) => v + 1);
          last = r.v;
        } catch (_) { setOnline(false); }
      }
      if (!stop) timer = setTimeout(tick, API_BASE ? 30000 : 8000);
    };
    tick();
    const vis = () => { if (!document.hidden) { clearTimeout(timer); tick(); } };
    document.addEventListener('visibilitychange', vis);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); };
  }, []);
  useEffect(() => { if (version) refreshPublic(); }, [version, refreshPublic]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  }, [lang]);
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); }, [theme]);

  const t = useCallback((k, v) => translate(lang, k, v), [lang]);

  const toast = useCallback((msg, type = 'success') => {
    const id = ++tid.current;
    setToasts((x) => [...x, { id, msg, type }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 4200);
  }, []);

  const errMsg = useCallback((e) => {
    const code = e && e.code ? e.code : 'UNEXPECTED_ERROR';
    const key = `err_${code}`;
    const s = translate(lang, key, e && e.data);
    return s === key ? `${translate(lang, 'err_UNEXPECTED_ERROR')} (${code})` : s;
  }, [lang]);

  const setAdmin = useCallback((a, token) => {
    if (token !== undefined) setToken(token);
    if (!a) setToken(null);
    setAdminState(a);
  }, []);

  /** Call an admin endpoint; handles expired sessions and shows errors as toasts. */
  const call = useCallback(async (channel, ...args) => {
    try {
      return await api(channel, ...args);
    } catch (e) {
      if (e.code === 'AUTH_REQUIRED' || e.code === 'SESSION_EXPIRED') setAdmin(null);
      toast(errMsg(e), 'error');
      throw e;
    }
  }, [toast, errMsg, setAdmin]);

  // language & theme are remembered per device
  const savePref = (patch) => { try { localStorage.setItem(PREF_KEY, JSON.stringify({ ...loadPrefs(), ...patch })); } catch (_) { /* ignore */ } };
  const setLang = useCallback((l) => { setLangState(l); savePref({ lang: l }); }, []);
  const setTheme = useCallback((th) => { setThemeState(th); savePref({ theme: th }); }, []);

  const value = useMemo(() => ({
    pub, ready, refreshPublic, admin, setAdmin, lang, setLang, theme, setTheme, t, toast, errMsg, call, toasts, version, online,
    name: (base) => (pub ? (lang === 'en' ? pub[`${base}En`] || pub[base] : pub[base]) : ''),
  }), [pub, ready, refreshPublic, admin, setAdmin, lang, setLang, theme, setTheme, t, toast, errMsg, call, toasts, version, online]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = () => useContext(Ctx);

/** Run `load` on mount, whenever deps change, and whenever data changes on any device. */
export function useLive(load, deps = []) {
  const { version } = useContext(Ctx);
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [version, ...deps]);
}
