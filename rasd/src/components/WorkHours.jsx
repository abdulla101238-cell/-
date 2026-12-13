import { useCallback, useEffect, useState } from 'react';
import { Clock, Save, X } from 'lucide-react';
import { useApp } from '../lib/app';
import { Button, Field, Input } from './ui';

/** Working hours & work period (replaces the old "cycles" tab). */
export default function WorkHours() {
  const { t, call, toast, refreshPublic } = useApp();
  const [w, setW] = useState(null);
  const [hol, setHol] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const c = await call('work:get');
    setW({ ...c, dailyH: (c.daily_minutes ?? 420) / 60, overH: (c.overtime_after ?? 450) / 60 });
  }, [call]);
  useEffect(() => { load(); }, [load]);
  if (!w) return null;
  const set = (k, v) => setW({ ...w, [k]: v });
  const toggleDay = (d) => set('work_days', w.work_days.includes(d) ? w.work_days.filter((x) => x !== d) : [...w.work_days, d].sort());
  const save = async () => {
    setBusy(true);
    try {
      await call('work:set', {
        start_date: w.start_date, end_date: w.end_date, work_days: w.work_days, holidays: w.holidays,
        start_time: w.start_time, end_time: w.end_time, late_grace: Number(w.late_grace), early_grace: Number(w.early_grace),
        daily_minutes: Math.round(Number(w.dailyH) * 60), overtime_after: Math.round(Number(w.overH) * 60),
      });
      toast(t('saved')); refreshPublic(); load();
    } finally { setBusy(false); }
  };
  return (
    <section id="work-hours" className="card p-5">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="flex flex-1 items-center gap-2 font-bold"><Clock className="size-4 text-gold-500" />{t('c_title')}</h3>
        <Button size="sm" icon={Save} loading={busy} onClick={save}>{t('save')}</Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label={t('c_start')} required><Input type="date" value={w.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
        <Field label={t('c_end')} required><Input type="date" value={w.end_date} onChange={(e) => set('end_date', e.target.value)} /></Field>
        <Field label={t('c_startTime')} required><Input type="time" value={w.start_time} onChange={(e) => set('start_time', e.target.value)} /></Field>
        <Field label={t('c_endTime')} required><Input type="time" value={w.end_time} onChange={(e) => set('end_time', e.target.value)} /></Field>
        <Field label={t('c_lateGrace')}><Input type="number" min="0" value={w.late_grace} onChange={(e) => set('late_grace', e.target.value)} /></Field>
        <Field label={t('c_earlyGrace')}><Input type="number" min="0" value={w.early_grace} onChange={(e) => set('early_grace', e.target.value)} /></Field>
        <Field label={t('c_dailyHours')}><Input type="number" min="1" max="24" step="0.25" value={w.dailyH} onChange={(e) => set('dailyH', e.target.value)} /></Field>
        <Field label={t('c_overtimeAfter')}><Input type="number" min="1" max="24" step="0.25" value={w.overH} onChange={(e) => set('overH', e.target.value)} /></Field>
        <div className="col-span-2 md:col-span-4">
          <span className="label">{t('c_workdays')}</span>
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <button key={d} type="button" onClick={() => toggleDay(d)}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${w.work_days.includes(d) ? 'border-navy-800 bg-navy-800 text-white dark:border-gold-400 dark:bg-gold-400 dark:text-navy-950' : 'border-navy-200 text-navy-500 hover:border-gold-400 dark:border-navy-700'}`}>{t(`wd${d}`)}</button>
            ))}
          </div>
        </div>
        <div className="col-span-2 md:col-span-4">
          <span className="label">{t('c_holidays')}</span>
          <div className="flex flex-wrap items-center gap-2">
            {w.holidays.map((h) => <span key={h} className="chip bg-gold-100 text-gold-700 dark:bg-gold-400/15 dark:text-gold-300">{h}<button type="button" onClick={() => set('holidays', w.holidays.filter((x) => x !== h))}><X className="size-3" /></button></span>)}
            <input type="date" className="input h-8 w-40 text-xs" value={hol} onChange={(e) => setHol(e.target.value)} />
            <Button size="sm" variant="outline" type="button" disabled={!hol} onClick={() => { if (!w.holidays.includes(hol)) set('holidays', [...w.holidays, hol].sort()); setHol(''); }}>{t('c_addHoliday')}</Button>
          </div>
        </div>
      </div>
    </section>
  );
}
