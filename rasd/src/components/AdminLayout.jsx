import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { watchForUpdates, reloadLatest } from '../lib/update';
import { LayoutDashboard, Users, ClipboardList, UserCheck, UserX, Timer, BarChart3, DatabaseBackup, Settings, LogOut, Monitor, Moon, Sun, Languages, Maximize2, Menu, X, WifiOff } from 'lucide-react';
import { useApp } from '../lib/app';
import { api, setFullscreen } from '../lib/api';
import { RasdLogo } from './ui';

const items = [
  { to: '/admin', icon: LayoutDashboard, key: 'nav_dashboard', end: true },
  { to: '/admin/teachers', icon: Users, key: 'nav_teachers' },
  { to: '/admin/attendance', icon: ClipboardList, key: 'nav_attendance' },
  { to: '/admin/present', icon: UserCheck, key: 'nav_present' },
  { to: '/admin/absence', icon: UserX, key: 'nav_absence' },
  { to: '/admin/late', icon: Timer, key: 'nav_late' },
  { to: '/admin/reports', icon: BarChart3, key: 'nav_reports' },
  { to: '/admin/backup', icon: DatabaseBackup, key: 'nav_backup', fullOnly: true },
  { to: '/admin/settings', icon: Settings, key: 'nav_settings', fullOnly: true },
];

export default function AdminLayout() {
  const { t, admin, setAdmin, lang, setLang, theme, setTheme, pub, refreshPublic, online } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [menu, setMenu] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => watchForUpdates(() => setUpdateReady(true)), []);
  useEffect(() => setMenu(false), [loc.pathname]);

  useEffect(() => {
    refreshPublic();
    const check = async () => { try { if (!(await api('auth:session'))) setAdmin(null); } catch (_) { /* offline */ } };
    check();
    const i = setInterval(check, 60000);
    return () => clearInterval(i);
  }, [setAdmin, refreshPublic]);

  const logout = async () => { await api('auth:logout'); setAdmin(null); nav('/'); };
  const openKiosk = async (full) => { if (full) await setFullscreen(true); nav('/'); };

  return (
    <div className="flex h-full">
      {menu && <div className="fixed inset-0 z-30 bg-navy-950/50 lg:hidden" onClick={() => setMenu(false)} />}
      <aside className={`fixed inset-y-0 start-0 z-40 flex w-64 shrink-0 flex-col bg-navy-900 text-navy-100 transition-transform dark:bg-[#08111d] lg:static ${menu ? '' : 'max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full'}`}>
        <div className="flex items-center gap-3 px-5 pb-4 pt-[calc(env(safe-area-inset-top)_+_1.5rem)]">
          <RasdLogo size={44} />
          <div className="flex-1">
            <div className="text-xl font-bold leading-tight text-white">{(lang === 'en' ? pub && pub.systemNameEn : pub && pub.systemName) || t('appName')}</div>
            <div className="text-[11px] text-gold-300">{t('adminPanel')}</div>
          </div>
          <button onClick={() => setMenu(false)} className="text-navy-300 lg:hidden"><X className="size-5" /></button>
        </div>
        <div className="gold-line mx-5 opacity-50" />
        <div className="mx-4 mt-4 rounded-xl bg-white/5 px-3 py-2.5 text-xs">
          <div className="text-navy-300">{t('officialHours')}</div>
          <div className="truncate font-semibold text-gold-200" dir="auto">{pub && pub.currentCycle ? <span dir="ltr">{pub.currentCycle.start_time} – {pub.currentCycle.end_time}</span> : t('noCycle')}</div>
        </div>
        <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3">
          {items.filter((it) => !it.fullOnly || (admin && admin.role !== 'limited')).map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end}
              className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-gradient-to-l from-gold-400 to-gold-300 text-navy-950 shadow-lg shadow-gold-500/20 ltr:bg-gradient-to-r' : 'text-navy-200 hover:bg-white/5 hover:text-white'}`}>
              <it.icon className="size-[18px]" />
              <span className="flex-1">{t(it.key)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/5 p-3">
          <button onClick={() => openKiosk(false)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-navy-200 hover:bg-white/5 hover:text-white"><Monitor className="size-4" />{t('openKiosk')}</button>
          <button onClick={() => openKiosk(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-navy-200 hover:bg-white/5 hover:text-white"><Maximize2 className="size-4" />{t('kioskMode')}</button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {!online && <div className="flex items-center justify-center gap-2 bg-bad-500 py-1.5 text-xs font-semibold text-white"><WifiOff className="size-4" />{t('offline')}</div>}
        {updateReady && (
          <div className="flex items-center justify-center gap-3 bg-gold-400 px-3 py-1.5 text-xs font-semibold text-navy-950">
            <span>{t('updateReady')}</span>
            <button onClick={reloadLatest} className="rounded-lg bg-navy-900 px-3 py-1 text-white hover:bg-navy-800">{t('updateNow')}</button>
          </div>
        )}
        <header className="flex h-[calc(4rem_+_env(safe-area-inset-top))] shrink-0 pt-[env(safe-area-inset-top)] items-center justify-between gap-2 border-b border-navy-100 bg-white/70 px-3 backdrop-blur dark:border-navy-800 dark:bg-navy-900/60 md:px-6">
          <button onClick={() => setMenu(true)} className="flex size-9 items-center justify-center rounded-xl hover:bg-navy-50 dark:hover:bg-navy-800 lg:hidden"><Menu className="size-5" /></button>
          <div className="hidden truncate text-sm text-navy-400 md:block">{lang === 'en' ? pub && pub.schoolNameEn : pub && pub.schoolName} — <span className="text-navy-600 dark:text-navy-200">{lang === 'en' ? pub && pub.committeeNameEn : pub && pub.committeeName}</span></div>
          <div className="flex items-center gap-2">
            <button onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-navy-600 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800"><Languages className="size-4" />{t('toggleLang')}</button>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="flex size-9 items-center justify-center rounded-xl text-navy-600 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800">{theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}</button>
            <div className="mx-2 h-6 w-px bg-navy-100 dark:bg-navy-800" />
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-full bg-navy-800 text-sm font-bold text-gold-400">{admin && admin.full_name ? admin.full_name.trim()[0] : 'A'}</div>
              <div className="hidden text-sm font-semibold sm:block">{admin && admin.full_name}</div>
            </div>
            <button onClick={logout} title={t('logout')} className="ms-1 flex size-9 items-center justify-center rounded-xl text-bad-500 hover:bg-bad-500/10"><LogOut className="size-4 rtl:rotate-180" /></button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-3 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
