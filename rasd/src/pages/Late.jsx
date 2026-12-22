import { useCallback, useMemo, useState } from 'react';
import { Timer, RefreshCw, CheckCircle2, HelpCircle, ChevronRight, ChevronLeft, Pencil } from 'lucide-react';
import { useApp, useLive } from '../lib/app';
import DataTable from '../components/DataTable';
import { PageHeader, Button, Stat, Segmented, Input, Select, Modal, Field } from '../components/ui';
import { todayStr, addDays, fmtDateLong, fmtTime12, dur, hm } from '../lib/format';
import { RecordModal } from './Attendance';

export const LATE_REASONS = ['ازدحام مروري', 'ظرف صحي', 'موعد طبي', 'ظرف عائلي', 'توصيل الأبناء', 'عطل في السيارة', 'استئذان مسبق', 'مهمة رسمية', 'بدون عذر', 'أخرى'];

function NoteInput({ value, onSave, placeholder }) {
  const [v, setV] = useState(value || '');
  return <Input value={v} placeholder={placeholder} className="h-9 min-w-36 text-sm" onChange={(e) => setV(e.target.value)}
    onBlur={() => { if ((v || '') !== (value || '')) onSave(v); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

/** Reason for every late arrival (late = first check-in after the start time + grace, e.g. after 07:10). */
export default function Late() {
  const { t, call, toast, lang, admin } = useApp();
  const canEdit = !!admin && admin.role !== 'limited';
  const [edit, setEdit] = useState(null);
  const [date, setDate] = useState(todayStr());
  const [data, setData] = useState({ rows: [] });
  const [show, setShow] = useState('all');
  const [sel, setSel] = useState(new Set());
  const [bulk, setBulk] = useState(null); // { reason, notes }

  const load = useCallback(async () => { setData(await call('late:day', { date })); setSel(new Set()); }, [call, date]);
  useLive(load, [load]);
  const rows = data.rows;
  const counts = useMemo(() => ({ all: rows.length, done: rows.filter((r) => r.reason).length, todo: rows.filter((r) => !r.reason).length }), [rows]);
  const shown = show === 'all' ? rows : rows.filter((r) => (show === 'done' ? !!r.reason : !r.reason));

  const save = async (ids, reason, notes) => {
    await call('late:set', { date, teacher_ids: ids, reason, notes });
    toast(reason ? t('lt_saved') : t('lt_cleared'));
    load();
  };

  const columns = [
    { key: 'personal_no', label: t('personal_no'), type: 'text-id', render: (r) => <span className="font-mono tabular-nums">{r.personal_no}</span> },
    { key: 'name', label: t('teacher'), align: 'start', render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'subject', label: t('subject') },
    { key: 'school', label: t('school'), defaultHidden: true },
    { key: 'first_in', label: t('lt_arrived'), value: (r) => fmtTime12(r.first_in, lang), render: (r) => <span className="font-semibold tabular-nums text-ok-600 dark:text-emerald-300">{fmtTime12(r.first_in, lang)}</span> },
    { key: 'late', label: t('col_late'), value: (r) => r.late, exportValue: (r) => dur(r.late), render: (r) => <span className="font-semibold tabular-nums text-gold-600">{dur(r.late)}</span> },
    {
      key: 'reason', label: t('lt_reason'), value: (r) => r.reason || '', render: (r) => (
        <Select value={r.reason || ''} className={`h-9 min-w-40 text-sm ${r.reason ? '' : 'border-gold-400'}`} onChange={(e) => save([r.teacher_id], e.target.value, r.notes)}>
          <option value="">{t('lt_choose')}</option>
          {[...new Set([...LATE_REASONS, ...(r.reason ? [r.reason] : [])])].map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
      ),
    },
    {
      key: 'notes', label: t('notes'), value: (r) => r.notes || '', render: (r) => (
        <NoteInput key={`${r.teacher_id}-${r.notes || ''}`} value={r.notes} placeholder={t('lt_notesPh')}
          onSave={(v) => (r.reason ? save([r.teacher_id], r.reason, v) : toast(t('lt_pickFirst'), 'error'))} />
      ),
    },
    canEdit && {
      key: '_a', label: t('actions'), noSort: true, noExport: true, render: (r) => (r.record
        ? <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEdit({ id: r.record.id, name: r.name, date, ci: hm(r.record.check_in), co: r.record.check_out ? hm(r.record.check_out) : '' })}>{t('a_editTimes')}</Button>
        : null),
    },
  ].filter(Boolean);

  return (
    <div>
      <PageHeader title={t('lt_title')} icon={Timer} subtitle={data.threshold ? t('lt_sub', { h: data.threshold }) : null}
        actions={<Button variant="outline" size="sm" icon={RefreshCw} onClick={load}>{t('refresh')}</Button>} />

      <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
        <span className="text-sm font-semibold text-navy-600 dark:text-navy-200">{t('date')}</span>
        <div className="flex items-center gap-1">
          <button className="flex size-9 items-center justify-center rounded-xl hover:bg-navy-50 dark:hover:bg-navy-800" title={t('ab_prev')} onClick={() => setDate(addDays(date, -1))}><ChevronRight className="size-4 ltr:rotate-180" /></button>
          <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-44" />
          <button className="flex size-9 items-center justify-center rounded-xl hover:bg-navy-50 dark:hover:bg-navy-800" title={t('ab_next')} onClick={() => setDate(addDays(date, 1))}><ChevronLeft className="size-4 ltr:rotate-180" /></button>
        </div>
        {date !== todayStr() && <Button size="sm" variant="ghost" onClick={() => setDate(todayStr())}>{t('ab_today')}</Button>}
        <span className="text-sm text-navy-500 dark:text-navy-300">{fmtDateLong(new Date(`${date}T12:00:00`), lang)}</span>
        {data.workday === false && <span className="text-xs text-navy-400">{t('lt_holiday')}</span>}
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label={t('lt_count')} value={counts.all} icon={Timer} accent="text-gold-600" onClick={() => setShow('all')} />
        <Stat label={t('lt_done')} value={counts.done} icon={CheckCircle2} accent="text-ok-500" onClick={() => setShow('done')} />
        <Stat label={t('lt_todo')} value={counts.todo} icon={HelpCircle} accent="text-bad-500" onClick={() => setShow('todo')} />
      </div>

      <div className="mb-3">
        <Segmented value={show} onChange={(v) => { setShow(v); setSel(new Set()); }} options={[
          { value: 'all', label: `${t('all')} (${counts.all})` },
          { value: 'todo', label: `${t('lt_todoShort')} (${counts.todo})` },
          { value: 'done', label: `${t('lt_doneShort')} (${counts.done})` },
        ]} />
      </div>

      <DataTable id="late" columns={columns} rows={shown} rowKey={(r) => r.teacher_id} selectable selected={sel} onSelect={setSel}
        emptyText={t('lt_empty')} exportInfo={{ title: `${t('lt_title')} — ${date}`, fileName: `late-${date}` }}
        toolbar={sel.size > 0 && <Button size="sm" variant="gold" icon={Timer} onClick={() => setBulk({ reason: '', notes: '' })}>{t('lt_bulk')} ({shown.filter((r) => sel.has(r.teacher_id)).length})</Button>} />

      <RecordModal rec={edit} teachers={[]} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />
      <Modal open={!!bulk} onClose={() => setBulk(null)} title={t('lt_bulk')} size="sm" icon={Timer}
        footer={<>
          <Button variant="ghost" onClick={() => setBulk(null)}>{t('cancel')}</Button>
          <Button disabled={!bulk || !bulk.reason} onClick={async () => { await save(shown.filter((r) => sel.has(r.teacher_id)).map((r) => r.teacher_id), bulk.reason, bulk.notes); setBulk(null); }}>{t('save')}</Button>
        </>}>
        {bulk && <div className="space-y-3">
          <Field label={t('lt_reason')} required>
            <Select value={bulk.reason} onChange={(e) => setBulk({ ...bulk, reason: e.target.value })}>
              <option value="">{t('lt_choose')}</option>
              {LATE_REASONS.map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </Field>
          <Field label={t('notes')}><Input value={bulk.notes} onChange={(e) => setBulk({ ...bulk, notes: e.target.value })} placeholder={t('lt_notesPh')} /></Field>
        </div>}
      </Modal>
    </div>
  );
}
