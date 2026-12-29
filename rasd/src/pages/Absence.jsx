import { useCallback, useMemo, useState } from 'react';
import { UserX, UserCheck, RefreshCw, Undo2, HelpCircle, ChevronRight, ChevronLeft } from 'lucide-react';
import { useApp, useLive } from '../lib/app';
import DataTable from '../components/DataTable';
import SubjectPicker from '../components/SubjectPicker';
import useSubjects from '../lib/useSubjects';
import { PageHeader, Button, Badge, Stat, Segmented, Input, ConfirmDialog } from '../components/ui';
import { todayStr, addDays, fmtDateLong } from '../lib/format';

/** Absences are entered by hand: not every teacher marks every day, so nobody is counted absent automatically. */
export default function Absence() {
  const { t, call, toast, lang } = useApp();
  const [date, setDate] = useState(todayStr());
  const [all, setRows] = useState([]);
  const [show, setShow] = useState('none');
  const [sel, setSel] = useState(new Set());
  const [ask, setAsk] = useState(null); // { ids, absent }
  const [subjects, setSubjects, subjOk] = useSubjects('absence');

  const load = useCallback(async () => {
    const r = await call('absence:day', { date });
    setRows(r.rows); setSel(new Set());
  }, [call, date]);
  useLive(load, [load]);

  const subjectList = useMemo(() => [...new Set(all.map((r) => r.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar')), [all]);
  const rows = useMemo(() => all.filter(subjOk), [all, subjOk]);
  const state = (r) => (r.present ? 'present' : r.absent ? 'absent' : 'none');
  const counts = useMemo(() => rows.reduce((c, r) => { c[state(r)]++; return c; }, { present: 0, absent: 0, none: 0 }), [rows]);
  const shown = useMemo(() => (show === 'all' ? rows : rows.filter((r) => state(r) === show)), [rows, show]);
  const selRows = shown.filter((r) => sel.has(r.teacher_id));
  const canMark = selRows.filter((r) => !r.present && !r.absent);
  const canUnmark = selRows.filter((r) => r.absent);

  const apply = async (ids, absent, notes) => {
    const r = await call('absence:set', { date, teacher_ids: ids, absent, notes });
    toast(`${absent ? t('ab_marked') : t('ab_unmarked')}: ${r.changed}${r.skipped ? ` — ${t('ab_skipped', { n: r.skipped })}` : ''}`);
    load();
  };

  const columns = [
    { key: 'personal_no', label: t('personal_no'), type: 'text-id', render: (r) => <span className="font-mono tabular-nums">{r.personal_no}</span> },
    { key: 'name', label: t('teacher'), align: 'start', render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'subject', label: t('subject') },
    { key: 'school', label: t('school') },
    { key: 'state', label: t('status'), value: (r) => t(`ab_${state(r)}`),
      render: (r) => <Badge tone={{ present: 'green', absent: 'red', none: 'navy' }[state(r)]}>{t(`ab_${state(r)}`)}</Badge> },
    { key: 'notes', label: t('notes'), defaultHidden: true },
    { key: 'marked_by', label: t('ab_by'), defaultHidden: true },
    {
      key: '_a', label: t('actions'), noSort: true, noExport: true, render: (r) => (
        r.present ? <span className="text-xs text-navy-400">—</span>
          : r.absent ? <Button size="sm" variant="outline" icon={Undo2} onClick={() => apply([r.teacher_id], false)}>{t('ab_undo')}</Button>
            : <Button size="sm" variant="danger" icon={UserX} onClick={() => apply([r.teacher_id], true)}>{t('ab_mark')}</Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title={t('ab_title')} icon={UserX} subtitle={t('ab_sub')}
        actions={<Button variant="outline" size="sm" icon={RefreshCw} onClick={load}>{t('refresh')}</Button>} />

      <div className="card mb-4 grid items-center gap-3 p-4 lg:grid-cols-[1fr_auto_1fr]">
        <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold text-navy-600 dark:text-navy-200">{t('date')}</span>
        <div className="flex items-center gap-1">
          <button className="flex size-9 items-center justify-center rounded-xl hover:bg-navy-50 dark:hover:bg-navy-800" title={t('ab_prev')} onClick={() => setDate(addDays(date, -1))}><ChevronRight className="size-4 ltr:rotate-180" /></button>
          <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-44" />
          <button className="flex size-9 items-center justify-center rounded-xl hover:bg-navy-50 dark:hover:bg-navy-800" title={t('ab_next')} onClick={() => setDate(addDays(date, 1))}><ChevronLeft className="size-4 ltr:rotate-180" /></button>
        </div>
        {date !== todayStr() && <Button size="sm" variant="ghost" onClick={() => setDate(todayStr())}>{t('ab_today')}</Button>}
        <span className="text-sm text-navy-500 dark:text-navy-300">{fmtDateLong(new Date(`${date}T12:00:00`), lang)}</span>
        </div>
        <div className="flex justify-center"><SubjectPicker value={subjects} list={subjectList} onChange={(v) => { setSubjects(v); setSel(new Set()); }} /></div>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label={t('ab_present')} value={counts.present} icon={UserCheck} accent="text-ok-500" onClick={() => setShow('present')} />
        <Stat label={t('ab_absentMany')} value={counts.absent} icon={UserX} accent="text-bad-500" onClick={() => setShow('absent')} />
        <Stat label={t('ab_noneMany')} value={counts.none} icon={HelpCircle} accent="text-navy-400" onClick={() => setShow('none')} />
      </div>

      <div className="mb-3">
        <Segmented value={show} onChange={(v) => { setShow(v); setSel(new Set()); }} options={[
          { value: 'none', label: `${t('ab_none')} (${counts.none})` },
          { value: 'absent', label: `${t('ab_absent')} (${counts.absent})` },
          { value: 'present', label: `${t('ab_present')} (${counts.present})` },
          { value: 'all', label: `${t('all')} (${rows.length})` },
        ]} />
      </div>

      <DataTable id="absence" columns={columns} rows={shown} rowKey={(r) => r.teacher_id} selectable selected={sel} onSelect={setSel}
        emptyText={t('ab_empty')} exportInfo={{ title: `${t('ab_title')} — ${date}`, fileName: `absence-${date}`, meta: subjects ? [[t('subject'), subjects.join('، ') || '—']] : [] }}
        toolbar={(canMark.length > 0 || canUnmark.length > 0) && (
          <div className="flex flex-wrap gap-2">
            {canMark.length > 0 && <Button size="sm" variant="danger" icon={UserX} onClick={() => setAsk({ ids: canMark.map((r) => r.teacher_id), absent: true })}>{t('ab_markSel')} ({canMark.length})</Button>}
            {canUnmark.length > 0 && <Button size="sm" variant="outline" icon={Undo2} onClick={() => setAsk({ ids: canUnmark.map((r) => r.teacher_id), absent: false })}>{t('ab_undoSel')} ({canUnmark.length})</Button>}
          </div>
        )} />

      <ConfirmDialog open={!!ask} onClose={() => setAsk(null)} danger={ask && ask.absent}
        title={ask ? (ask.absent ? t('ab_markSel') : t('ab_undoSel')) : ''}
        message={ask ? `${ask.ids.length} ${t('selected')} — ${fmtDateLong(new Date(`${date}T12:00:00`), lang)}` : ''}
        onConfirm={async () => { await apply(ask.ids, ask.absent); }} />
    </div>
  );
}
