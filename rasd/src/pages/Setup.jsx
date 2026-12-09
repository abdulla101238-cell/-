import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, CalendarRange } from 'lucide-react';
import { useApp } from '../lib/app';
import { api, native } from '../lib/api';
import { RasdLogo, Button, Field, Input } from '../components/ui';
import { todayStr, addDays } from '../lib/format';

export default function Setup() {
  const { t, setAdmin, errMsg, refreshPublic, lang, setLang } = useApp();
  const nav = useNavigate();
  const [a, setA] = useState({ full_name: '', username: 'admin', password: '', confirm: '' });
  const [c, setC] = useState({ name: lang === 'en' ? 'Central marking — Semester 1' : 'التصحيح المركزي — الفصل الدراسي الأول', academic_year: '2026-2027', semester: lang === 'en' ? 'First' : 'الأول', start_date: todayStr(), end_date: addDays(todayStr(), 14), start_time: '07:00', end_time: '14:00' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (a.password !== a.confirm) { setErr(t('passwordMismatch')); return; }
    setBusy(true);
    try {
      const r = await api('auth:setup', {
        admin: { full_name: a.full_name, username: a.username, password: a.password },
        settings: { language: lang },
        cycle: { ...c, work_days: [0, 1, 2, 3, 4], late_grace: 10, early_grace: 10, daily_minutes: 420, overtime_after: 450 },
      });
      setAdmin(r.admin, r.token); await refreshPublic(); nav('/admin/teachers');
    } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="pattern-bg flex min-h-full items-center justify-center p-6">
      <form onSubmit={submit} className="card w-full max-w-3xl p-8 animate-pop">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <RasdLogo size={60} />
            <div>
              <h1 className="text-2xl font-bold">{t('setup_title')}</h1>
              <p className="text-sm text-navy-400">{t('setup_sub')}</p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}>{t('toggleLang')}</Button>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h2 className="mb-3 flex items-center gap-2 font-bold"><ShieldCheck className="size-4 text-gold-500" />{t('setup_admin')}</h2>
            <div className="space-y-3">
              <Field label={t('fullName')} required><Input value={a.full_name} onChange={(e) => setA({ ...a, full_name: e.target.value })} required /></Field>
              <Field label={t('username')} required><Input value={a.username} onChange={(e) => setA({ ...a, username: e.target.value })} required dir="ltr" /></Field>
              <Field label={t('password')} required><Input type="password" value={a.password} onChange={(e) => setA({ ...a, password: e.target.value })} required minLength={6} /></Field>
              <Field label={t('confirmPassword')} required><Input type="password" value={a.confirm} onChange={(e) => setA({ ...a, confirm: e.target.value })} required /></Field>
            </div>
          </div>
          <div>
            <h2 className="mb-3 flex items-center gap-2 font-bold"><CalendarRange className="size-4 text-gold-500" />{t('setup_cycle')}</h2>
            <div className="space-y-3">
              <Field label={t('c_name')} required><Input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} required /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('c_year')}><Input value={c.academic_year} onChange={(e) => setC({ ...c, academic_year: e.target.value })} /></Field>
                <Field label={t('c_semester')}><Input value={c.semester} onChange={(e) => setC({ ...c, semester: e.target.value })} /></Field>
                <Field label={t('c_start')}><Input type="date" value={c.start_date} onChange={(e) => setC({ ...c, start_date: e.target.value })} /></Field>
                <Field label={t('c_end')}><Input type="date" value={c.end_date} onChange={(e) => setC({ ...c, end_date: e.target.value })} /></Field>
                <Field label={t('c_startTime')}><Input type="time" value={c.start_time} onChange={(e) => setC({ ...c, start_time: e.target.value })} /></Field>
                <Field label={t('c_endTime')}><Input type="time" value={c.end_time} onChange={(e) => setC({ ...c, end_time: e.target.value })} /></Field>
              </div>
            </div>
          </div>
        </div>
        {native() && <ConnectExtra />}
        {err && <div className="mt-5 rounded-xl bg-bad-500/10 p-3 text-sm font-medium text-bad-500">{err}</div>}
        <div className="mt-6 flex justify-end"><Button type="submit" size="lg" loading={busy}>{t('setup_finish')}</Button></div>
      </form>
    </div>
  );
}

function ConnectExtra() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-6 rounded-2xl border border-dashed border-navy-200 p-4 dark:border-navy-700">
      <button type="button" className="text-sm font-semibold text-gold-600 hover:underline" onClick={() => setOpen(!open)}>{t('setup_extra')}</button>
      {open && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label={t('s_connectHint')} className="min-w-64 flex-1"><Input dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="192.168.1.10" /></Field>
          <Button type="button" loading={busy} onClick={async () => { setBusy(true); setMsg(''); const r = await native().connect(url); setBusy(false); if (!r.ok) setMsg(t('err_SERVER_UNREACHABLE')); }}>{t('s_connectBtn')}</Button>
          {msg && <div className="w-full text-sm text-bad-500">{msg}</div>}
        </div>
      )}
    </div>
  );
}
