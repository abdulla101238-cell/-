import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, Plus, Pencil, Trash2, Clock4, AlertTriangle } from 'lucide-react';
import { useApp } from '../lib/app';
import DataTable from '../components/DataTable';
import { PageHeader, Button, Modal, Field, Input, Textarea, Select, Badge, IconButton, ConfirmDialog } from '../components/ui';
import { todayStr, addDays, hm, dur, fmtDate } from '../lib/format';

const statusTone = { open: 'green', closed: 'navy', incomplete: 'red' };

export default function Attendance() {
  const { t, call, toast, lang } = useApp();
  const [params] = useSearchParams();
  const initialStatus = params.get('status') || '';
  const [f, setF] = useState({ from: initialStatus ? '' : addDays(todayStr(), -6), to: initialStatus ? '' : todayStr(), status: initialStatus, cycleId: '' });
  const [rows, setRows] = useState([]);
  const [cycles, setCycles] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [sel, setSel] = useState(new Set());
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [bulk, setBulk] = useState(false);

  const load = useCallback(async () => {
    setRows(await call('attendance:list', { from: f.from || undefined, to: f.to || undefined, status: f.status || undefined, cycleId: f.cycleId || undefined }));
    setSel(new Set());
  }, [call, f]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { (async () => { setCycles(await call('cycles:list')); setTeachers((await call('stats:filterOptions')).teachers); })(); }, [call]);

  const columns = useMemo(() => [
    { key: 'date', label: t('date'), render: (r) => <span className="tabular-nums">{fmtDate(r.date, lang)}</span>, exportValue: (r) => fmtDate(r.date, lang) },
    { key: 'weekday', label: t('day'), value: (r) => t(`wd${new Date(r.date).getDay()}`), defaultHidden: true },
    { key: 'personal_no', label: t('personal_no'), type: 'text-id', render: (r) => <span className="font-mono tabular-nums">{r.personal_no}</span> },
    { key: 'name', label: t('teacher'), align: 'start', render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'subject', label: t('subject') },
    { key: 'school', label: t('school'), defaultHidden: true },
    { key: 'group_name', label: t('group_name'), defaultHidden: true },
    { key: 'check_in', label: t('check_in'), value: (r) => hm(r.check_in), render: (r) => <span className="font-semibold tabular-nums text-ok-600 dark:text-emerald-300">{hm(r.check_in)}</span> },
    { key: 'check_out', label: t('check_out'), value: (r) => hm(r.check_out), render: (r) => <span className="font-semibold tabular-nums text-bad-500">{hm(r.check_out)}</span> },
    { key: 'minutes', label: t('duration'), value: (r) => r.minutes, exportValue: (r) => (r.minutes == null ? '' : dur(r.minutes)), render: (r) => <span className="tabular-nums">{r.minutes == null ? '—' : dur(r.minutes)}</span> },
    { key: 'status', label: t('status'), value: (r) => t(`s_${r.status}`), render: (r) => <Badge tone={statusTone[r.status]}>{t(`s_${r.status}`)}</Badge> },
    { key: 'source', label: t('source'), value: (r) => t(`src_${r.source}`), render: (r) => <span className="text-xs text-navy-400">{t(`src_${r.source}`)}</span> },
    { key: 'notes', label: t('notes'), defaultHidden: true },
    {
      key: '_a', label: t('actions'), noSort: true, noExport: true, render: (r) => (
        <div className="flex justify-center gap-0.5">
          {r.status === 'incomplete' && <Button size="sm" variant="gold" onClick={() => setEdit({ ...r, ci: hm(r.check_in) === '—' ? '' : hm(r.check_in), co: '' })}>{t('a_fix')}</Button>}
          <IconButton icon={Pencil} title={t('edit')} onClick={() => setEdit({ ...r, ci: r.check_in ? hm(r.check_in) : '', co: r.check_out ? hm(r.check_out) : '' })} />
          <IconButton icon={Trash2} title={t('delete')} variant="dangerGhost" onClick={() => setDel(r)} />
        </div>
      ),
    },
  ], [t, lang]);

  const incompleteCount = rows.filter((r) => r.status === 'incomplete').length;
  const selectedOpen = rows.filter((r) => sel.has(r.id) && r.check_in && !r.check_out);

  return (
    <div>
      <PageHeader title={t('a_title')} icon={ClipboardList}
        actions={<Button icon={Plus} onClick={() => setEdit({ teacher_id: '', date: todayStr(), ci: '', co: '', notes: '' })}>{t('a_add')}</Button>} />
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <Field label={t('from')}><Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className="w-40" /></Field>
        <Field label={t('to')}><Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className="w-40" /></Field>
        <Field label={t('status')}>
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className="w-40">
            <option value="">{t('all')}</option><option value="open">{t('s_open')}</option><option value="closed">{t('s_closed')}</option><option value="incomplete">{t('s_incomplete')}</option>
          </Select>
        </Field>
        <Field label={t('r_cycle')}>
          <Select value={f.cycleId} onChange={(e) => setF({ ...f, cycleId: e.target.value })} className="w-56">
            <option value="">{t('all')}</option>
            {cycles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Button variant="ghost" onClick={() => setF({ from: '', to: '', status: '', cycleId: '' })}>{t('reset')}</Button>
        {incompleteCount > 0 && (
          <div className="ms-auto flex items-center gap-2 rounded-xl bg-bad-500/10 px-3 py-2 text-xs font-medium text-bad-500"><AlertTriangle className="size-4" />{t('a_approveHint')}</div>
        )}
      </div>
      <DataTable id="attendance" columns={columns} rows={rows} selectable selected={sel} onSelect={setSel}
        toolbar={selectedOpen.length > 0 && <Button size="sm" variant="gold" icon={Clock4} onClick={() => setBulk(true)}>{t('a_closeSelected')} ({selectedOpen.length})</Button>}
        exportInfo={{ title: t('a_title'), fileName: 'attendance', meta: [[t('r_period'), `${f.from ? fmtDate(f.from, lang) : '…'} – ${f.to ? fmtDate(f.to, lang) : '…'}`]] }} />

      <RecordModal rec={edit} teachers={teachers} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger requireReason title={t('a_deleteQ')}
        message={del && `${del.name} — ${fmtDate(del.date, lang)} (${hm(del.check_in)} – ${hm(del.check_out)})`} confirmText={t('delete')}
        onConfirm={async (reason) => { await call('attendance:delete', del.id, reason); toast(t('done')); load(); }} />
      <ConfirmDialog open={bulk} onClose={() => setBulk(false)} requireReason title={t('a_closeSelected')}
        message={`${selectedOpen.length} ${t('selected')}`}
        onConfirm={async (reason) => { const r = await call('attendance:bulkClose', { ids: selectedOpen.map((x) => x.id), useCycleEnd: true }, reason); toast(`${t('done')}: ${r.done}`); load(); }} />
    </div>
  );
}

export function RecordModal({ rec, teachers, onClose, onSaved }) {
  const { t, call, toast } = useApp();
  const [r, setR] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setR(rec); setReason(''); }, [rec]);
  if (!r) return null;
  const isNew = !r.id;
  const save = async () => {
    setBusy(true);
    try {
      const payload = { date: r.date, check_in: r.ci || null, check_out: r.co || null, notes: r.notes };
      if (isNew) await call('attendance:add', { ...payload, teacher_id: Number(r.teacher_id) }, reason);
      else await call('attendance:update', r.id, payload, reason);
      toast(t('saved')); onSaved();
    } catch (_) { /* shown */ } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={isNew ? t('a_add') : `${t('a_edit')} — ${r.name}`} icon={isNew ? Plus : Pencil}
      footer={<><Button variant="ghost" onClick={onClose}>{t('cancel')}</Button><Button loading={busy} disabled={!reason.trim() || (isNew && !r.teacher_id)} onClick={save}>{t('save')}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        {isNew && (
          <Field label={t('teacher')} required className="col-span-2">
            <Select value={r.teacher_id} onChange={(e) => setR({ ...r, teacher_id: e.target.value })}>
              <option value="">{t('selectTeacher')}</option>
              {teachers.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.personal_no}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t('date')} required className="col-span-2"><Input type="date" value={r.date} onChange={(e) => setR({ ...r, date: e.target.value })} /></Field>
        <Field label={t('check_in')}><Input type="time" value={r.ci} onChange={(e) => setR({ ...r, ci: e.target.value })} /></Field>
        <Field label={t('check_out')}><Input type="time" value={r.co} onChange={(e) => setR({ ...r, co: e.target.value })} /></Field>
        <Field label={t('notes')} className="col-span-2"><Input value={r.notes || ''} onChange={(e) => setR({ ...r, notes: e.target.value })} /></Field>
        <Field label={t('reason')} required className="col-span-2"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('reasonPh')} /></Field>
      </div>
    </Modal>
  );
}
