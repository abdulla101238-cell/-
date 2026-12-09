import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, User } from 'lucide-react';
import { useApp } from '../lib/app';
import { api } from '../lib/api';
import { RasdLogo, Button } from '../components/ui';

export default function Login() {
  const { t, setAdmin, errMsg, name, pub } = useApp();
  const nav = useNavigate();
  const [u, setU] = useState(''); const [p, setP] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api('auth:login', { username: u, password: p }); setAdmin(r.admin, r.token); nav('/admin'); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="flex h-full">
      <div className="relative hidden flex-1 flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-navy-800 to-navy-950 text-white lg:flex">
        <div className="pattern-bg absolute inset-0 opacity-60" />
        <div className="relative flex flex-col items-center gap-5 text-center">
          <RasdLogo size={120} />
          <div className="text-6xl font-bold">{(pub && pub.systemName) || 'كنترول الحد'}</div>
          <div className="text-2xl font-semibold tracking-[.2em] text-gold-400">{(pub && pub.systemNameEn) || 'Al Hidd Control'}</div>
          <div className="gold-line w-72" />
          <div className="text-lg">{t('appTagline')}</div>
          <div className="text-navy-100">{name('committeeName')} — {name('schoolName')}</div>
          <div className="mt-4 text-sm text-gold-300">{t('motto')}</div>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center p-8">
        <form onSubmit={submit} className="w-full max-w-sm animate-fade">
          <div className="mb-8 lg:hidden"><RasdLogo size={64} /></div>
          <h1 className="text-2xl font-bold">{t('login_title')}</h1>
          <p className="mb-8 mt-1 text-sm text-navy-400">{t('login_sub')}</p>
          <label className="label text-center">{t('username')}</label>
          <div className="relative mb-4">
            <User className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-300" />
            <input className="input h-12 px-10 text-center text-base" value={u} onChange={(e) => setU(e.target.value)} autoFocus />
          </div>
          <label className="label text-center">{t('password')}</label>
          <div className="relative mb-4">
            <Lock className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-300" />
            <input className="input h-12 px-10 text-center text-base" type="password" value={p} onChange={(e) => setP(e.target.value)} />
          </div>
          {err && <div className="mb-4 rounded-xl bg-bad-500/10 p-3 text-sm font-medium text-bad-500 animate-shake">{err}</div>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>{t('login_btn')}</Button>
          <button type="button" onClick={() => nav('/')} className="mt-6 flex w-full items-center justify-center gap-1.5 text-sm text-navy-400 hover:text-navy-700 dark:hover:text-white">
            <ArrowRight className="size-4 ltr:rotate-180" />{t('backToKiosk')}
          </button>
        </form>
      </div>
    </div>
  );
}
