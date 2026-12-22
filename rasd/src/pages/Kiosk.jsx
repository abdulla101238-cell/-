import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, LogOut, Delete, ShieldCheck, Languages, Moon, Sun, CheckCircle2, XCircle, UserRound, Clock3, AlertTriangle, Power, Maximize, RefreshCw } from 'lucide-react';
import { useApp } from '../lib/app';
import { api, native, setFullscreen } from '../lib/api';
import { translate } from '../lib/i18n';
import { play } from '../lib/sound';
import { fmtDateLong, fmtTime12, durLong } from '../lib/format';
import { KIOSK_LATE_REASONS, EARLY_REASONS } from '../lib/lateReasons';
import { watchForUpdates, reloadLatest } from '../lib/update';
import { RasdLogo, OrgLogo } from '../components/ui';

function Clock({ lang, compact = false }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);
  const h = now.getHours(); const pad = (n) => String(n).padStart(2, '0');
  const ap = h >= 12 ? (lang === 'en' ? 'PM' : 'م') : (lang === 'en' ? 'AM' : 'ص');
  if (compact) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-navy-50/70 px-3 py-1.5 dark:bg-navy-950/60">
        <div className="flex items-baseline gap-1.5 font-bold tabular-nums text-navy-900 dark:text-white" dir="ltr">
          <span className="text-2xl">{pad(((h + 11) % 12) + 1)}:{pad(now.getMinutes())}</span>
          <span className="text-sm text-gold-600 dark:text-gold-300">:{pad(now.getSeconds())}</span>
          <span className="text-sm text-gold-600 dark:text-gold-400">{ap}</span>
        </div>
        <div className="truncate text-xs font-medium text-navy-500 dark:text-navy-300">{fmtDateLong(now, lang)}</div>
      </div>
    );
  }
  return (
    <div className="text-center">
      <div className="flex items-baseline justify-center gap-3 font-bold tabular-nums tracking-tight text-white" dir="ltr">
        <span className="text-7xl xl:text-8xl">{pad(((h + 11) % 12) + 1)}:{pad(now.getMinutes())}</span>
        <span className="text-3xl text-gold-300 xl:text-4xl">:{pad(now.getSeconds())}</span>
        <span className="text-2xl text-gold-400">{ap}</span>
      </div>
      <div className="mt-2 text-lg font-medium text-navy-100 xl:text-xl">{fmtDateLong(now, lang)}</div>
    </div>
  );
}

export default function Kiosk() {
  const app = useApp();
  const { pub, t, refreshPublic, name } = app;
  const nav = useNavigate();
  const [lang, setLang] = useState(app.lang);
  const [dark, setDark] = useState(app.theme === 'dark');
  const [id, setId] = useState('');
  const [info, setInfo] = useState(null); // lookup result
  const [lookupErr, setLookupErr] = useState(null);
  const [result, setResult] = useState(null); // {type:'in'|'out'|'error', ...}
  const [busy, setBusy] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [reloading, setReloading] = useState(false);
  // load the newest version of the system (after an update was published)
  const hardReload = async () => { setReloading(true); await reloadLatest(); };
  // a new version was published: reload by itself as soon as nobody is using the screen
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => watchForUpdates(() => setUpdateReady(true)), []);
  const [lateAsk, setLateAsk] = useState(null); // { kind: 'in'|'out', name, minutes } while asking for a late / early-leave reason
  useEffect(() => {
    if (!updateReady || id || result || lateAsk || busy || exitOpen) return undefined;
    const h = setTimeout(() => { setReloading(true); reloadLatest(); }, 3000); // still idle 3 s later
    return () => clearTimeout(h);
  }, [updateReady, id, result, lateAsk, busy, exitOpen]);
  const idleRef = useRef();
  const resultTimer = useRef();
  const inputRef = useRef();
  const tt = useCallback((k, v) => translate(lang, k, v), [lang]);
  const sound = pub ? pub.sound !== false : true;

  useEffect(() => { refreshPublic(); const i = setInterval(refreshPublic, 60000); return () => clearInterval(i); }, [refreshPublic]);

  useEffect(() => { setLang(app.lang); }, [app.lang]);
  useEffect(() => {
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    document.documentElement.classList.toggle('dark', dark);
  }, [lang, dark]);
  useEffect(() => () => {
    document.documentElement.dir = app.lang === 'en' ? 'ltr' : 'rtl';
    document.documentElement.classList.toggle('dark', app.theme === 'dark');
  }, [app.lang, app.theme]);

  const minLen = (pub && pub.idLength) || 9;
  const maxLen = minLen;

  const reset = useCallback(() => {
    setId(''); setInfo(null); setLookupErr(null); setResult(null); setLateAsk(null);
    clearTimeout(resultTimer.current);
    inputRef.current && inputRef.current.focus();
  }, []);

  // idle reset
  useEffect(() => {
    clearTimeout(idleRef.current);
    if (id && !result) idleRef.current = setTimeout(reset, lateAsk ? 90000 : 30000);
    return () => clearTimeout(idleRef.current);
  }, [id, result, reset, lateAsk]);

  // live lookup
  useEffect(() => {
    setInfo(null); setLookupErr(null);
    if (id.length < minLen) return undefined;
    const h = setTimeout(async () => {
      try { setInfo(await api('kiosk:lookup', id)); } catch (e) { setLookupErr(e); }
    }, 300);
    return () => clearTimeout(h);
  }, [id, minLen, maxLen]);

  const errorText = (e) => {
    const k = `err_${e.code}`;
    const data = { ...(e.data || {}) };
    if (data.since) data.since = fmtTime12(data.since, lang);
    const s = tt(k, data);
    return s === k ? tt('err_UNEXPECTED_ERROR') : s;
  };

  const showResult = (r, ms) => {
    setResult(r);
    clearTimeout(resultTimer.current);
    resultTimer.current = setTimeout(reset, ms);
  };

  const act = async (kind, extra) => {
    if (busy || result) return;
    if (!id) { play('error', sound); showResult({ type: 'error', message: tt('err_ID_REQUIRED') }, 2500); return; }
    setBusy(true);
    try {
      // a late first check-in, or a check-out before the end of the day: ask for the reason first
      if (!extra) {
        let inf = info;
        if (!inf) { try { inf = await api('kiosk:lookup', id); } catch (_) { inf = null; } }
        if (kind === 'in' && inf && !inf.isIn && inf.lateMinutes > 0) { play('warn', sound); setLateAsk({ kind, name: inf.name, minutes: inf.lateMinutes }); return; }
        if (kind === 'out' && inf && inf.isIn && inf.earlyMinutes > 0) { play('warn', sound); setLateAsk({ kind, name: inf.name, minutes: inf.earlyMinutes }); return; }
      }
      const r = await api(kind === 'in' ? 'kiosk:checkIn' : 'kiosk:checkOut', id, ...(extra ? [extra] : []));
      setLateAsk(null);
      play(kind === 'in' ? 'success' : 'checkout', sound);
      showResult({ type: kind, ...r }, ((pub && pub.successResetSec) || 4) * 1000 + (r.pendingIncomplete ? 2000 : 0));
    } catch (e) {
      play(e.code === 'TOO_SOON' || e.code === 'ALREADY_CHECKED_IN' ? 'warn' : 'error', sound);
      showResult({ type: 'error', code: e.code, name: e.data && e.data.name, message: errorText(e) }, 4500);
    } finally { setBusy(false); }
  };

  const press = (d) => {
    if (result) return;
    play('tap', sound);
    if (d === 'clear') setId('');
    else if (d === 'back') setId((x) => x.slice(0, -1));
    else setId((x) => (x.length < maxLen ? x + d : x));
  };

  // physical keyboard
  useEffect(() => {
    const h = (e) => {
      if (exitOpen) return;
      if (lateAsk) { if (e.key === 'Escape') setLateAsk(null); return; }
      if (result) { if (e.key === 'Escape' || e.key === 'Enter') reset(); return; }
      const ar = '٠١٢٣٤٥٦٧٨٩'.indexOf(e.key);
      if (/^[0-9]$/.test(e.key) || ar >= 0) { e.preventDefault(); press(ar >= 0 ? String(ar) : e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
      else if (e.key === 'Escape') press('clear');
      else if (e.key === 'F1') { e.preventDefault(); act('in'); }
      else if (e.key === 'F2') { e.preventDefault(); act('out'); }
      else if (e.key === 'Enter' && info) { e.preventDefault(); act(info.isIn ? 'out' : 'in'); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  useEffect(() => { const n = native(); return n ? n.onKioskExitRequest(() => setExitOpen(true)) : undefined; }, []);

  const suggested = info ? (info.isIn ? 'out' : 'in') : null;
  const noCycle = pub && !pub.currentCycle;

  return (
    <div className={`relative flex h-full flex-col overflow-hidden ${dark ? 'bg-navy-950' : 'bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950'}`}>
      <div className="pattern-bg pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute -top-40 start-1/2 size-[700px] -translate-x-1/2 rounded-full bg-gold-400/10 blur-3xl rtl:translate-x-1/2" />

      {/* header: logos & tools on the sides, school name centered */}
      <header className="relative z-10 grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 px-3 pt-[calc(env(safe-area-inset-top)_+_clamp(.5rem,2vh,1.25rem))] md:grid-cols-[1fr_auto_1fr] md:gap-4 md:px-8">
        <div className="hidden items-center gap-3 justify-self-start md:flex">
          <OrgLogo src={pub && pub.ministryLogo} size={60} fallback={false} />
        </div>
        <div className="order-last col-span-2 text-center text-white md:order-none md:col-span-1">
          <div className="text-xs font-medium text-gold-300 md:text-base">{name('ministryName')}</div>
          <div className="mt-0.5 text-[clamp(1.15rem,5.6vw,1.6rem)] font-extrabold leading-tight tracking-tight drop-shadow md:mt-1 md:text-[clamp(2rem,5.5vh,3rem)]">{name('schoolName')}</div>
          <div className="mx-auto my-[clamp(.2rem,.8vh,.5rem)] h-px w-32 md:w-48 bg-gradient-to-r from-transparent via-gold-400 to-transparent" />
          <div className="text-sm font-semibold text-gold-200 md:text-[clamp(1rem,2.6vh,1.25rem)]">{name('committeeName')}</div>
        </div>
        <div className="col-span-2 flex items-center justify-between gap-2 md:col-span-1 md:justify-self-end">
          <span className="md:hidden"><OrgLogo src={pub && pub.ministryLogo} size={34} fallback={false} /></span>
          <div className="flex items-center gap-1.5 md:gap-2">
          <button onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))} className="flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"><Languages className="size-4" /><span className="hidden sm:inline">{lang === 'en' ? 'العربية' : 'English'}</span></button>
          <button onClick={hardReload} disabled={reloading} title={tt('kiosk_reloadHint')} className="flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-2.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60"><RefreshCw className={`size-4 ${reloading ? 'animate-spin' : ''}`} /><span className="hidden sm:inline">{tt('kiosk_reload')}</span></button>
          <button onClick={() => setDark((d) => !d)} className="flex size-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20">{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</button>
          <button onClick={() => nav(app.admin ? '/admin' : '/login')} className="flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"><ShieldCheck className="size-4" /><span>{tt('kiosk_admin')}</span></button>
          </div>
          <span className="hidden md:block"><OrgLogo src={pub && pub.schoolLogo} size={60} /></span>
        </div>
      </header>

      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-6 overflow-y-auto px-3 pt-[clamp(.5rem,1.6vh,1rem)] pb-[calc(env(safe-area-inset-bottom)_+_clamp(.5rem,1.6vh,1rem))] sm:px-4 lg:flex-row lg:gap-16 lg:px-8">
        {/* left: clock & welcome */}
        <section className="hidden max-w-md flex-1 flex-col items-center gap-7 lg:flex">
          <Clock lang={lang} />
          <div className="gold-line w-64" />
          <div className="text-center">
            <div className="text-3xl font-bold text-white">{lang === 'en' ? (pub && pub.welcomeMessageEn) || tt('kiosk_welcome') : (pub && pub.welcomeMessage) || tt('kiosk_welcome')}</div>
            <div className="mt-2 text-lg text-navy-100">{tt('kiosk_enterId')}</div>
          </div>
          {pub && pub.currentCycle && (
            <div className="flex items-center gap-2 rounded-full border border-gold-400/30 bg-white/5 px-4 py-2 text-sm text-gold-200">
              <Clock3 className="size-4" /> {tt('officialHours')} • <span dir="ltr">{pub.currentCycle.start_time} – {pub.currentCycle.end_time}</span>
            </div>
          )}
        </section>

        {/* right: entry card */}
        <section className="w-full max-w-[460px]">
          <div className="rounded-[28px] border border-white/10 bg-white p-[clamp(.75rem,2.4vh,1.5rem)] shadow-2xl shadow-black/40 dark:bg-navy-900">
            <div className="mb-[clamp(.5rem,1.4vh,.75rem)] lg:hidden"><Clock lang={lang} compact /></div>
            {noCycle && <div className="mb-3 flex items-center gap-2 rounded-xl bg-bad-500/10 p-3 text-sm font-medium text-bad-500"><AlertTriangle className="size-4" />{tt('kiosk_noCycle')}</div>}
            <div className="relative">
              <input ref={inputRef} readOnly value={id} placeholder={tt('kiosk_idPh')} dir="ltr"
                className={`h-[clamp(2.75rem,8.5vh,5rem)] w-full rounded-2xl border-2 bg-navy-50/60 text-center text-[clamp(1.75rem,4.6vh,2.25rem)] font-bold tracking-[.25em] text-navy-900 outline-none transition placeholder:text-xl placeholder:font-medium placeholder:tracking-normal placeholder:text-navy-300 dark:bg-navy-950 dark:text-white ${lookupErr ? 'border-bad-500' : info ? 'border-ok-500' : 'border-navy-100 focus:border-gold-400 dark:border-navy-700'}`} />
            </div>
            <div className="mt-[clamp(.5rem,1.4vh,.75rem)] flex h-[clamp(2.25rem,6.5vh,4rem)] items-center justify-center rounded-2xl bg-navy-50/60 px-4 dark:bg-navy-950/60">
              {info ? (
                <div className="flex w-full items-center gap-3 animate-fade">
                  <div className="flex size-10 items-center justify-center rounded-full bg-navy-800 text-gold-400"><UserRound className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-bold">{info.name}</div>
                    <div className={`text-xs font-semibold ${info.isIn ? 'text-ok-500' : 'text-navy-400'}`}>
                      {info.isIn ? `${tt('kiosk_currentlyIn')} ${fmtTime12(info.since, lang)}` : tt('kiosk_notIn')}
                    </div>
                  </div>
                </div>
              ) : lookupErr ? (
                <div className="flex items-center gap-2 text-sm font-semibold text-bad-500 animate-shake"><AlertTriangle className="size-4" />{errorText(lookupErr)}</div>
              ) : (
                <div className="text-sm text-navy-300">{tt('kiosk_enterId')}</div>
              )}
            </div>

            <div className="mt-[clamp(.5rem,1.8vh,1rem)] grid grid-cols-3 gap-[clamp(.375rem,1.1vh,.625rem)]" dir="ltr">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'].map((k) => (
                <button key={k} onClick={() => press(k)}
                  className={`h-[clamp(2.5rem,8vh,4.75rem)] rounded-2xl text-[clamp(1.875rem,5.2vh,2.75rem)] font-extrabold transition active:scale-95 ${k === 'clear' ? 'bg-gold-100 text-gold-700 !text-lg hover:bg-gold-200 dark:bg-gold-400/15 dark:text-gold-300' : k === 'back' ? 'bg-navy-100 text-navy-700 hover:bg-navy-200 dark:bg-navy-800 dark:text-navy-100' : 'bg-navy-50 text-navy-900 hover:bg-navy-100 dark:bg-navy-800/70 dark:text-white dark:hover:bg-navy-700'}`}>
                  {k === 'clear' ? tt('kiosk_clear') : k === 'back' ? <Delete className="mx-auto size-8 rtl:rotate-180" /> : k}
                </button>
              ))}
            </div>

            <div className="mt-[clamp(.5rem,1.8vh,1rem)] grid grid-cols-2 gap-2 sm:gap-3">
              <button onClick={() => act('in')} disabled={busy}
                className={`flex h-[clamp(2.75rem,8.5vh,5rem)] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-ok-500 px-1 text-[clamp(.95rem,4.3vw,1.25rem)] sm:gap-2 font-bold text-white shadow-lg shadow-ok-500/30 transition hover:bg-ok-600 active:scale-[.98] disabled:opacity-60 ${suggested === 'in' ? 'ring-4 ring-ok-500/40 ring-offset-2 dark:ring-offset-navy-900' : ''}`}>
                <LogIn className="size-5 shrink-0 rtl:rotate-180 sm:size-6" />{tt('kiosk_checkIn')}
              </button>
              <button onClick={() => act('out')} disabled={busy}
                className={`flex h-[clamp(2.75rem,8.5vh,5rem)] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl bg-bad-500 px-1 text-[clamp(.95rem,4.3vw,1.25rem)] sm:gap-2 font-bold text-white shadow-lg shadow-bad-500/30 transition hover:bg-bad-600 active:scale-[.98] disabled:opacity-60 ${suggested === 'out' ? 'ring-4 ring-bad-500/40 ring-offset-2 dark:ring-offset-navy-900' : ''}`}>
                <LogOut className="size-5 shrink-0 rtl:rotate-180 sm:size-6" />{tt('kiosk_checkOut')}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 flex items-center justify-center gap-3 pb-[clamp(.5rem,1.6vh,1rem)] text-sm text-navy-200 max-sm:hidden [@media(max-height:700px)]:hidden">
        <RasdLogo size={26} />
        <span className="font-bold text-white">{(lang === 'en' ? pub && pub.systemNameEn : pub && pub.systemName) || t('appName')}</span>
        <span className="text-gold-400">|</span>
        <span>{tt('kiosk_footer')}</span>
      </footer>

      {result && <ResultOverlay r={result} lang={lang} tt={tt} onClose={reset} showDuration={!pub || pub.showDuration !== false} />}
      {lateAsk && !result && <ReasonDialog ask={lateAsk} lang={lang} tt={tt} busy={busy} endTime={pub && pub.currentCycle && pub.currentCycle.end_time}
        onCancel={() => setLateAsk(null)}
        onConfirm={(reason, notes) => act(lateAsk.kind, lateAsk.kind === 'in' ? { lateReason: reason, lateNotes: notes } : { earlyReason: reason, earlyNotes: notes })} />}
      {exitOpen && <ExitKiosk tt={tt} onClose={() => setExitOpen(false)} />}
    </div>
  );
}


function ReasonDialog({ ask, lang, tt, busy, endTime, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const isIn = ask.kind === 'in';
  const reasons = isIn ? KIOSK_LATE_REASONS : EARLY_REASONS;
  const fmtEnd = (hhmm) => { if (!hhmm) return ''; const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? (lang === 'en' ? 'PM' : 'م') : (lang === 'en' ? 'AM' : 'ص')}`; };
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-navy-950/75 p-3 backdrop-blur-md animate-fade sm:p-6">
      <div className="my-auto w-full max-w-lg rounded-[28px] bg-white p-5 shadow-2xl dark:bg-navy-900 animate-pop sm:p-7">
        <div className="flex items-start gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold-400/20 text-gold-600"><Clock3 className="size-6" /></div>
          <div className="min-w-0">
            <div className="text-xl font-bold sm:text-2xl">{ask.name}</div>
            <div className="mt-1 text-base font-semibold text-bad-500">{isIn ? tt('kiosk_lateMsg', { d: durLong(ask.minutes, lang) }) : tt('kiosk_earlyMsg', { d: durLong(ask.minutes, lang), t: fmtEnd(endTime) })}</div>
          </div>
        </div>
        <div className="mt-4 text-sm font-semibold text-navy-600 dark:text-navy-200">{tt(isIn ? 'kiosk_lateChoose' : 'kiosk_earlyChoose')}</div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {reasons.map((r) => (
            <button key={r} onClick={() => setReason(r)}
              className={`min-h-12 rounded-2xl border-2 px-3 py-2 text-[15px] font-bold transition active:scale-[.98] ${reason === r ? 'border-gold-500 bg-gold-50 text-navy-900 dark:bg-gold-400/15 dark:text-white' : 'border-navy-100 bg-navy-50/60 text-navy-700 hover:border-gold-300 dark:border-navy-700 dark:bg-navy-800/60 dark:text-navy-100'}`}>
              {r}
            </button>
          ))}
        </div>
        {reason === 'أخرى' && (
          <input className="input mt-3" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} placeholder={tt('kiosk_lateOther')} autoFocus />
        )}
        <div className="mt-5 grid grid-cols-[1fr_auto] gap-2">
          <button onClick={() => onConfirm(reason, notes)} disabled={!reason || busy}
            className={`flex h-14 items-center justify-center gap-2 rounded-2xl text-lg font-bold text-white shadow-lg transition active:scale-[.98] disabled:opacity-40 ${isIn ? 'bg-ok-500 shadow-ok-500/30 hover:bg-ok-600' : 'bg-bad-500 shadow-bad-500/30 hover:bg-bad-600'}`}>
            {isIn ? <LogIn className="size-6 rtl:rotate-180" /> : <LogOut className="size-6 rtl:rotate-180" />}{tt(isIn ? 'kiosk_checkIn' : 'kiosk_checkOut')}
          </button>
          <button onClick={onCancel} className="h-14 rounded-2xl px-5 text-base font-semibold text-navy-500 hover:bg-navy-50 dark:text-navy-300 dark:hover:bg-navy-800">{tt('cancel')}</button>
        </div>
      </div>
    </div>
  );
}

function ResultOverlay({ r, lang, tt, onClose, showDuration }) {
  const ok = r.type !== 'error';
  const isIn = r.type === 'in';
  return (
    <div onClick={onClose} className="absolute inset-0 z-40 flex items-center justify-center bg-navy-950/70 p-6 backdrop-blur-md animate-fade">
      <div className={`w-full max-w-xl rounded-[32px] bg-white p-10 text-center shadow-2xl dark:bg-navy-900 ${ok ? 'animate-pop' : 'animate-shake'}`}>
        <div className={`mx-auto flex size-28 items-center justify-center rounded-full ${ok ? (isIn ? 'bg-ok-500/10 text-ok-500' : 'bg-gold-400/20 text-gold-600') : 'bg-bad-500/10 text-bad-500'}`}>
          {ok ? <CheckCircle2 className="size-16" /> : <XCircle className="size-16" />}
        </div>
        {r.name && <div className="mt-5 text-3xl font-bold">{ok && isIn ? `${tt('kiosk_hello')} ${r.name}` : r.name}</div>}
        <div className={`mt-3 text-2xl font-bold ${ok ? (isIn ? 'text-ok-500' : 'text-gold-600') : 'text-bad-500'}`}>
          {ok ? tt(isIn ? 'kiosk_inOk' : 'kiosk_outOk') : r.message}
        </div>
        {ok && (
          <>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy-50 px-5 py-2 text-xl font-bold tabular-nums dark:bg-navy-800">
              <Clock3 className="size-5 text-gold-500" />{fmtTime12(r.time, lang)}
            </div>
            {isIn && r.lateMinutes > 0 && <div className="mt-3 text-sm font-semibold text-bad-500">{tt('kiosk_lateBy')}: {durLong(r.lateMinutes, lang)}{r.lateReason ? ` — ${r.lateReason}` : ''}</div>}
            {!isIn && r.earlyReason && <div className="mt-3 text-sm font-semibold text-gold-700 dark:text-gold-300">{tt('kiosk_earlyReason')}: {r.earlyReason}</div>}
            {!isIn && showDuration && (
              <div className="mx-auto mt-5 max-w-xs rounded-2xl bg-gold-50 p-4 dark:bg-gold-400/10"><div className="text-xs text-gold-700 dark:text-gold-300">{tt('kiosk_dayTotal')}</div><div className="mt-1 text-xl font-bold">{durLong(r.dayMinutes, lang)}</div></div>
            )}
            <div className="mt-5 text-lg text-navy-500 dark:text-navy-300">{tt(isIn ? 'kiosk_inMsg' : 'kiosk_outMsg')}</div>
            {r.pendingIncomplete > 0 && <div className="mt-3 rounded-xl bg-gold-50 p-3 text-sm font-semibold text-gold-700 dark:bg-gold-400/10 dark:text-gold-300">{tt('kiosk_pending')}</div>}
          </>
        )}
      </div>
    </div>
  );
}

function ExitKiosk({ tt, onClose }) {
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState('');
  const go = async (kind) => {
    setErr('');
    try {
      await api('auth:verify', { username: u, password: p });
      if (kind === 'quit' && native()) await native().quit();
      else await setFullscreen(false);
      onClose();
    } catch (e) { setErr(tt(`err_${e.code}`)); }
  };
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-navy-950/70 p-6 backdrop-blur-md animate-fade">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl dark:bg-navy-900 animate-pop" onKeyDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center gap-2 text-lg font-bold"><Maximize className="size-5 text-gold-500" />{tt('kiosk_exitTitle')}</div>
        <input className="input mb-2" placeholder={tt('username')} value={u} onChange={(e) => setU(e.target.value)} autoFocus />
        <input className="input mb-2" type="password" placeholder={tt('password')} value={p} onChange={(e) => setP(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go('exit')} />
        {err && <div className="mb-2 text-sm text-bad-500">{err}</div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="h-10 flex-1 rounded-xl bg-navy-800 px-4 text-sm font-semibold text-white" onClick={() => go('exit')}>{tt('kiosk_exitBtn')}</button>
          <button className="flex h-10 items-center gap-1 rounded-xl bg-bad-500 px-3 text-sm font-semibold text-white" onClick={() => go('quit')}><Power className="size-4" />{tt('kiosk_quit')}</button>
          <button className="h-10 rounded-xl px-3 text-sm" onClick={onClose}>{tt('cancel')}</button>
        </div>
      </div>
    </div>
  );
}
