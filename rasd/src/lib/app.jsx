import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { translate } from './i18n';

const Ctx = createContext(null);

export function AppProvider({ children }) {
  const [pub, setPub] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState('ar');
  const [theme, setThemeState] = useState('light');
  const [toasts, setToasts] = useState([]);
  const tid = useRef(0);

  const refreshPublic = useCallback(async () => {
    const p = await api('settings:public');
    setPub(p);
    return p;
  }, []);

  useEffect(() => {
    (async () => {
      const p = await refreshPublic();
      setLangState(p.language || 'ar');
      setThemeState(p.theme || 'light');
      setAdmin(await api('auth:session'));
      setReady(true);
    })();
  }, [refreshPublic]);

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

  /** Call an admin endpoint; handles expired sessions and shows errors as toasts. */
  const call = useCallback(async (channel, ...args) => {
    try {
      return await api(channel, ...args);
    } catch (e) {
      if (e.code === 'AUTH_REQUIRED' || e.code === 'SESSION_EXPIRED') setAdmin(null);
      toast(errMsg(e), 'error');
      throw e;
    }
  }, [toast, errMsg]);

  const persistPref = useCallback(async (patch) => {
    if (admin) { try { await api('settings:set', patch); } catch (_) { /* ignore */ } }
  }, [admin]);
  const setLang = useCallback((l) => { setLangState(l); persistPref({ language: l }); }, [persistPref]);
  const setTheme = useCallback((th) => { setThemeState(th); persistPref({ theme: th }); }, [persistPref]);

  const value = useMemo(() => ({
    pub, ready, refreshPublic, admin, setAdmin, lang, setLang, theme, setTheme, t, toast, errMsg, call, toasts,
    name: (base) => (pub ? (lang === 'en' ? pub[`${base}En`] || pub[base] : pub[base]) : ''),
  }), [pub, ready, refreshPublic, admin, lang, setLang, theme, setTheme, t, toast, errMsg, call, toasts]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = () => useContext(Ctx);
