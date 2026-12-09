import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarRange, Plus, Pencil, Star, Archive, ArchiveRestore, Trash2, Users, Clock, X, Flame, Timer } from 'lucide-react';
import { useApp, useLive } from '../lib/app';
import { PageHeader, Button, Modal, Field, Input, Textarea, Badge, ConfirmDialog, Toggle, Empty } from '../components/ui';
import { fmtDate, todayStr, addDays } from '../lib/format';

const blank = () => ({ name: '', academic_year: '', semester: '', start_date: todayStr(), end_date: addDays(todayStr(), 14), work_days: [0, 1, 2, 3, 4], holidays: [], start_time: '07:00', end_time: '14:00', late_grace: 10, early_grace: 10, subjects: [], notes: '', dailyH: 7, overH: 7.5, include_all_teachers: true, make_current: false });
const splitList = (s) => s.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);

export default function Cycles() {
  const { t, call, toast, lang, refreshPublic } = useApp();
  const [list, setList] = useState([]);
  const [form, setForm] = useState(null);
  const [parts, setParts] = useState(null);
  const [del, setDel] = useState(null);
  const load = useCallback(async () => { setList(await call('cycles:list')); refreshPublic(); }, [call, refreshPublic]);
  useLive(load, [load]);

  const save = async () => {
    const { id, dailyH, overH, subjectsText, groupsText, ...d } = form;
    const payload = { ...d, subjects: splitList(subjectsText ?? (d.subjects || []).join('\n')), daily_minutes: Math.round(Number(dailyH) * 60), overtime_after: Math.round(Number(overH) * 60) };
    if (id) await call('cycles:update', id, payload); else await call('cycles:create', payload);
    toast(t('saved')); setForm(null); load();
  };

  return (
    <div>
      <PageHeader title={t('c_title')} icon={CalendarRange} actions={<Button icon={Plus} onClick={() => setForm(blank())}>{t('c_add')}</Button>} />
      {!list.length && <Empty text={t('noData')} />}
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {list.map((c) => (
          <div key={c.id} className={`card relative overflow-hidden p-5 ${c.is_current ? 'ring-2 ring-gold-400' : ''} ${c.status === 'archived' ? 'opacity-75' : ''}`}>
            {c.is_current && <div className="absolute end-0 top-0 rounded-es-2xl bg-gold-400 px-3 py-1 text-xs font-bold text-navy-950"><Star className="me-1 inline size-3" />{t('c_current')}</div>}
            <div className="mb-1 text-lg font-bold">{c.name}</div>
            <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
              {c.academic_year && <Badge>{t('c_year')}: {c.academic_year}</Badge>}
              {c.semester && <Badge>{t('c_semester')}: {c.semester}</Badge>}
              <Badge tone={c.status === 'archived' ? 'gray' : 'green'}>{c.status === 'archived' ? t('c_archived') : t('c_active')}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Info label={t('c_start')} value={fmtDate(c.start_date, lang)} />
              <Info label={t('c_end')} value={fmtDate(c.end_date, lang)} />
              <Info label={t('officialHours')} value={<span dir="ltr">{c.start_time} – {c.end_time}</span>} icon={Clock} />
              <Info label={t('c_workdays')} value={c.work_days.map((d) => t(`wd${d}`).slice(0, lang === 'en' ? 3 : 10)).join('، ')} />
              <Info label={t('c_dailyHours')} value={`${(c.daily_minutes ?? 420) / 60}`} icon={Timer} />
              <Info label={t('c_overtimeAfter')} value={`${(c.overtime_after ?? 450) / 60}`} icon={Flame} />
              <Info label={t('c_participants')} value={c.participants} icon={Users} />
              <Info label={t('c_records')} value={c.records} />
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-navy-100 pt-3 dark:border-navy-800">
              <Button size="sm" variant="outline" icon={Pencil} onClick={() => setForm({ ...c, subjectsText: c.subjects.join('\n'), dailyH: (c.daily_minutes ?? 420) / 60, overH: (c.overtime_after ?? 450) / 60 })}>{t('edit')}</Button>
              <Button size="sm" variant="outline" icon={Users} onClick={() => setParts(c)}>{t('c_manage')}</Button>
              {!c.is_current && c.status === 'active' && <Button size="sm" variant="gold" icon={Star} onClick={async () => { await call('cycles:setCurrent', c.id); load(); }}>{t('c_setCurrent')}</Button>}
              {c.status === 'active'
                ? <Button size="sm" variant="ghost" icon={Archive} onClick={async () => { await call('cycles:archive', c.id, true); load(); }}>{t('c_archive')}</Button>
                : <Button size="sm" variant="ghost" icon={ArchiveRestore} onClick={async () => { await call('cycles:archive', c.id, false); load(); }}>{t('c_restore')}</Button>}
              {!c.records && <Button size="sm" variant="dangerGhost" icon={Trash2} onClick={() => setDel(c)}>{t('delete')}</Button>}
            </div>
          </div>
        ))}
      </div>

      <CycleForm form={form} setForm={setForm} onSave={save} />
      <Participants cycle={parts} onClose={() => setParts(null)} onSaved={load} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger requireReason title={`${t('delete')} — ${del ? del.name : ''}`}
        onConfirm={async (reason) => { await call('cycles:delete', del.id, reason); load(); }} />
    </div>
  );
}

function Info({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl bg-navy-50/60 px-3 py-2 dark:bg-navy-950/40">
      <div className="flex items-center gap-1 text-[11px] text-navy-400">{Icon && <Icon className="size-3" />}{label}</div>
      <div className="font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function CycleForm({ form, setForm, onSave }) {
  const { t } = useApp();
  const [hol, setHol] = useState('');
  if (!form) return null;
  const set = (k, v) => setForm({ ...form, [k]: v });
  const toggleDay = (d) => set('work_days', form.work_days.includes(d) ? form.work_days.filter((x) => x !== d) : [...form.work_days, d].sort());
  return (
    <Modal open onClose={() => setForm(null)} size="lg" title={form.id ? t('c_edit') : t('c_add')} icon={CalendarRange}
      footer={<><Button variant="ghost" onClick={() => setForm(null)}>{t('cancel')}</Button><Button onClick={onSave}>{t('save')}</Button></>}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label={t('c_name')} required className="col-span-2 md:col-span-4"><Input value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
        <Field label={t('c_year')} className="col-span-1 md:col-span-2"><Input value={form.academic_year || ''} onChange={(e) => set('academic_year', e.target.value)} placeholder="2026-2027" /></Field>
        <Field label={t('c_semester')} className="col-span-1 md:col-span-2"><Input value={form.semester || ''} onChange={(e) => set('semester', e.target.value)} /></Field>
        <Field label={t('c_start')} required><Input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
        <Field label={t('c_end')} required><Input type="date" value={form.end_date} onChange={(e) => set('end_date', e.target.value)} /></Field>
        <Field label={t('c_startTime')} required><Input type="time" value={form.start_time} onChange={(e) => set('start_time', e.target.value)} /></Field>
        <Field label={t('c_endTime')} required><Input type="time" value={form.end_time} onChange={(e) => set('end_time', e.target.value)} /></Field>
        <Field label={t('c_lateGrace')} className="col-span-1 md:col-span-2"><Input type="number" min="0" value={form.late_grace} onChange={(e) => set('late_grace', e.target.value)} /></Field>
        <Field label={t('c_earlyGrace')} className="col-span-1 md:col-span-2"><Input type="number" min="0" value={form.early_grace} onChange={(e) => set('early_grace', e.target.value)} /></Field>
        <div className="col-span-2 md:col-span-4">
          <span className="label">{t('c_workdays')}</span>
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <button key={d} type="button" onClick={() => toggleDay(d)}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${form.work_days.includes(d) ? 'border-navy-800 bg-navy-800 text-white dark:border-gold-400 dark:bg-gold-400 dark:text-navy-950' : 'border-navy-200 text-navy-500 hover:border-gold-400 dark:border-navy-700'}`}>{t(`wd${d}`)}</button>
            ))}
          </div>
        </div>
        <div className="col-span-2 md:col-span-4">
          <span className="label">{t('c_holidays')}</span>
          <div className="flex flex-wrap items-center gap-2">
            {form.holidays.map((h) => <span key={h} className="chip bg-gold-100 text-gold-700 dark:bg-gold-400/15 dark:text-gold-300">{h}<button type="button" onClick={() => set('holidays', form.holidays.filter((x) => x !== h))}><X className="size-3" /></button></span>)}
            <input type="date" className="input h-8 w-40 text-xs" value={hol} onChange={(e) => setHol(e.target.value)} />
            <Button size="sm" variant="outline" type="button" disabled={!hol} onClick={() => { if (!form.holidays.includes(hol)) set('holidays', [...form.holidays, hol].sort()); setHol(''); }}>{t('c_addHoliday')}</Button>
          </div>
        </div>
        <Field label={t('c_dailyHours')} className="col-span-1 md:col-span-2"><Input type="number" min="1" max="24" step="0.25" value={form.dailyH} onChange={(e) => set('dailyH', e.target.value)} /></Field>
        <Field label={t('c_overtimeAfter')} className="col-span-1 md:col-span-2"><Input type="number" min="1" max="24" step="0.25" value={form.overH} onChange={(e) => set('overH', e.target.value)} /></Field>
        <Field label={t('c_subjects')} hint={t('c_listHint')} className="col-span-2 md:col-span-4"><Textarea value={form.subjectsText ?? ''} onChange={(e) => set('subjectsText', e.target.value)} /></Field>
        <Field label={t('notes')} className="col-span-2 md:col-span-4"><Input value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} /></Field>
        {!form.id && <div className="col-span-2 md:col-span-4 grid gap-x-6 md:grid-cols-2">
          <Toggle label={t('c_includeAll')} checked={form.include_all_teachers} onChange={(v) => set('include_all_teachers', v)} />
          <Toggle label={t('c_makeCurrent')} checked={form.make_current} onChange={(v) => set('make_current', v)} />
        </div>}
      </div>
    </Modal>
  );
}

function Participants({ cycle, onClose, onSaved }) {
  const { t, call, toast } = useApp();
  const [teachers, setTeachers] = useState([]);
  const [sel, setSel] = useState(new Set());
  const [q, setQ] = useState('');
  useEffect(() => {
    if (!cycle) return;
    (async () => {
      const [ts, c] = await Promise.all([call('teachers:list', { active: true }), call('cycles:get', cycle.id)]);
      setTeachers(ts); setSel(new Set(c.participantIds)); setQ('');
    })();
  }, [cycle, call]);
  const shown = useMemo(() => teachers.filter((x) => !q || x.name.includes(q) || x.personal_no.includes(q) || (x.subject || '').includes(q)), [teachers, q]);
  if (!cycle) return null;
  const allShown = shown.length && shown.every((x) => sel.has(x.id));
  return (
    <Modal open onClose={onClose} size="lg" title={`${t('c_manage')} — ${cycle.name}`} icon={Users}
      footer={<><span className="me-auto text-sm text-navy-500">{sel.size} {t('selected')}</span><Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        <Button onClick={async () => { await call('cycles:setParticipants', cycle.id, [...sel]); toast(t('saved')); onSaved(); onClose(); }}>{t('save')}</Button></>}>
      <p className="mb-3 text-sm text-navy-500">{t('c_partHint')}</p>
      <div className="mb-3 flex gap-2">
        <Input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant="outline" onClick={() => { const n = new Set(sel); shown.forEach((x) => (allShown ? n.delete(x.id) : n.add(x.id))); setSel(n); }}>{t('selectAll')}</Button>
      </div>
      <div className="grid max-h-[50vh] gap-1 overflow-y-auto md:grid-cols-2">
        {shown.map((x) => (
          <label key={x.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm transition ${sel.has(x.id) ? 'border-gold-400 bg-gold-50 dark:bg-gold-400/10' : 'border-navy-100 dark:border-navy-800'}`}>
            <input type="checkbox" className="size-4 accent-navy-800" checked={sel.has(x.id)} onChange={() => { const n = new Set(sel); n.has(x.id) ? n.delete(x.id) : n.add(x.id); setSel(n); }} />
            <span className="flex-1"><span className="font-semibold">{x.name}</span><span className="block text-xs text-navy-400">{x.personal_no}{x.subject ? ` • ${x.subject}` : ''}</span></span>
          </label>
        ))}
      </div>
    </Modal>
  );
}
