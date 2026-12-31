import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, Plus, Pencil, Trash2, Clock4, AlertTriangle, Undo2 } from 'lucide-react';
import { useApp, useLive } from '../lib/app';
import DataTable from '../components/DataTable';
import SubjectPicker from '../components/SubjectPicker';
import useSubjects from '../lib/useSubjects';
import { PageHeader, Button, Modal, Field, Input, Textarea, Select, Badge, IconButton, ConfirmDialog } from '../components/ui';
import { todayStr, hm, dur, fmtDate } from '../lib/format';
import { EARLY_REASONS, LATE_REASONS } from '../lib/lateReasons';

const statusTone = { open: 'green', closed: 'navy', incomplete: 'red', absent: 'red' };

export default function Attendance() {
  const { t, call, toast, lang, admin } = useApp();
  const canEdit = !!admin && admin.role !== 'limited';
  const [params] = useSearchParams();
  const initialStatus = params.get('status') || '';
  const [f, setF] = useState({ from: initialStatus ? '' : todayStr(), to: initialStatus ? '' : todayStr(), status: initialStatus });
  const [rows, setRows] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [subjectList, setSubjectList] = useState([]);
  const [subjects, setSubjects, subjOk] = useSubjects('attendance');
  const [sel, setSel] = useState(new Set());
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [bulk, setBulk] = useState(false);

  const load = useCallback(async () => {
    if (f.status === 'absent') {
      // recorded absences (entered on the absence page) in the chosen period
      const list = await call('absence:list', { from: f.from || undefined, to: f.to || undefined });
      setRows(list.map((a) => ({ ...a, id: `abs-${a.id}`, absence_id: a.id, status: 'absent', source: null, check_in: null, check_out: null, minutes: null, marked_by: a.created_by })));
    } else setRows(await call('attendance:list', { from: f.from || undefined, to: f.to || undefined, status: f.status || undefined }));
    setSel(new Set());
  }, [call, f]);
  useLive(load, [load]);
  useEffect(() => { (async () => { const o = await call('stats:filterOptions'); setTeachers(o.teachers); setSubjectList(o.subjects); })(); }, [call]);

  const columns = useMemo(() => [
    { key: 'date', label: t('date'), render: (r) => <span className="tabular-nums">{fmtDate(r.date, lang)}</span>, exportValue: (r) => fmtDate(r.date, lang) },
    { key: 'weekday', label: t('day'), value: (r) => t(`wd${new Date(r.date).getDay()}`), defaultHidden: true },
    { key: 'personal_no', label: t('personal_no'), type: 'text-id', render: (r) => <span className="font-mono tabular-nums">{r.personal_no}</span> },
    { key: 'name', label: t('teacher'), align: 'start', render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'subject', label: t('subject') },
    { key: 'school', label: t('school') },
    { key: 'check_in', label: t('check_in'), value: (r) => hm(r.check_in), render: (r) => <span className="font-semibold tabular-nums text-ok-600 dark:text-emerald-300">{hm(r.check_in)}</span> },
    { key: 'check_out', label: t('check_out'), value: (r) => hm(r.check_out), render: (r) => <span className="font-semibold tabular-nums text-bad-500">{hm(r.check_out)}</span> },
    { key: 'minutes', label: t('duration'), value: (r) => r.minutes, exportValue: (r) => (r.minutes == null ? '' : dur(r.minutes)), render: (r) => <span className="tabular-nums">{r.minutes == null ? '—' : dur(r.minutes)}</span> },
    { key: 'status', label: t('status'), value: (r) => t(`s_${r.status}`), render: (r) => <Badge tone={statusTone[r.status]}>{t(`s_${r.status}`)}</Badge> },
    { key: 'source', label: t('source'), value: (r) => (r.source ? t(`src_${r.source}`) : (r.marked_by || '')), render: (r) => <span className="text-xs text-navy-400">{r.source ? t(`src_${r.source}`) : (r.marked_by || '')}</span> },
    { key: 'late_reason', label: t('col_late_reason'), value: (r) => [r.late_reason, r.late_notes].filter(Boolean).join(' — '), render: (r) => (r.late_reason ? <span className="text-xs">{r.late_reason}{r.late_notes ? <span className="text-navy-400"> — {r.late_notes}</span> : null}</span> : '') },
    { key: 'early_reason', label: t('col_early_reason'), value: (r) => [r.early_reason, r.early_notes].filter(Boolean).join(' — '), render: (r) => (r.early_reason ? <span className="text-xs">{r.early_reason}{r.early_notes ? <span className="text-navy-400"> — {r.early_notes}</span> : null}</span> : '') },
    { key: 'notes', label: t('notes'), defaultHidden: true },
    canEdit && {
      key: '_a', label: t('actions'), noSort: true, noExport: true, render: (r) => (
        r.status === 'absent' ? (
          <Button size="sm" variant="outline" icon={Undo2} onClick={async () => { await call('absence:set', { date: r.date, teacher_ids: [r.teacher_id], absent: false }); toast(t('done')); load(); }}>{t('a_undoAbsent')}</Button>
        ) : <div className="flex justify-center gap-0.5">
          {r.status === 'incomplete' && <Button size="sm" variant="gold" onClick={() => setEdit({ ...r, ci: hm(r.check_in) === '—' ? '' : hm(r.check_in), co: '' })}>{t('a_fix')}</Button>}
          <IconButton icon={Pencil} title={t('edit')} onClick={() => setEdit({ ...r, ci: r.check_in ? hm(r.check_in) : '', co: r.check_out ? hm(r.check_out) : '' })} />
          <IconButton icon={Trash2} title={t('delete')} variant="dangerGhost" onClick={() => setDel(r)} />
        </div>
      ),
    },
  ].filter(Boolean), [t, lang, canEdit, call, toast, load]);

  const shownRows = useMemo(() => rows.filter(subjOk), [rows, subjOk]);
  const incompleteCount = shownRows.filter((r) => r.status === 'incomplete').length;
  const selectedOpen = shownRows.filter((r) => sel.has(r.id) && r.check_in && !r.check_out);

  return (
    <div>
      <PageHeader title={t('a_title')} icon={ClipboardList}
        actions={canEdit && <Button icon={Plus} onClick={() => setEdit({ teacher_id: '', date: todayStr(), ci: '', co: '', notes: '' })}>{t('a_add')}</Button>} />
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <Field label={t('from')}><Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className="w-40" /></Field>
        <Field label={t('to')}><Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className="w-40" /></Field>
        <Field label={t('status')}>
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className="w-40">
            <option value="">{t('all')}</option><option value="open">{t('s_open')}</option><option value="closed">{t('s_closed')}</option><option value="incomplete">{t('s_incomplete')}</option><option value="absent">{t('s_absent')}</option>
          </Select>
        </Field>
        <SubjectPicker value={subjects} list={subjectList} onChange={setSubjects} />
        <Button variant="ghost" onClick={() => { setF({ from: todayStr(), to: todayStr(), status: '' }); setSubjects(null); }}>{t('reset')}</Button>
        {incompleteCount > 0 && (
          <div className="ms-auto flex items-center gap-2 rounded-xl bg-bad-500/10 px-3 py-2 text-xs font-medium text-bad-500"><AlertTriangle className="size-4" />{t('a_approveHint')}</div>
        )}
      </div>
      <DataTable id="attendance-v2" columns={columns} rows={shownRows} selectable={canEdit} selected={sel} onSelect={setSel}
        toolbar={canEdit && selectedOpen.length > 0 && <Button size="sm" variant="gold" icon={Clock4} onClick={() => setBulk(true)}>{t('a_closeSelected')} ({selectedOpen.length})</Button>}
        exportInfo={{ title: f.status === 'absent' ? t('a_absentList') : t('a_title'), fileName: f.status === 'absent' ? 'absent-list' : 'attendance', meta: [[t('r_period'), `${f.from ? fmtDate(f.from, lang) : '…'} – ${f.to ? fmtDate(f.to, lang) : '…'}`], ...(subjects ? [[t('subject'), subjects.join('، ') || '—']] : [])] }} />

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
  const [existing, setExisting] = useState(null);
  useEffect(() => { setR(rec); setReason(''); setExisting(null); }, [rec]);
  // adding for a teacher who already has a record that day -> edit that record instead of creating an overlapping one
  const tid = r && !r.id ? r.teacher_id : null; const day = r && !r.id ? r.date : null;
  useEffect(() => {
    let off = false;
    if (!tid || !day) { setExisting(null); return undefined; }
    (async () => {
      const list = await call('attendance:list', { from: day, to: day, teacherId: Number(tid) });
      const first = list.filter((x) => x.check_in || x.check_out).sort((a, b) => String(a.check_in || a.check_out).localeCompare(String(b.check_in || b.check_out)))[0];
      if (!off) { setExisting(first || null); if (first) setR((cur) => (cur && !cur.ci && !cur.co ? { ...cur, ci: first.check_in ? hm(first.check_in) : '', co: first.check_out ? hm(first.check_out) : '' } : cur)); }
    })().catch(() => {});
    return () => { off = true; };
  }, [tid, day, call]);
  // late reason of this teacher on this day (kept in late_reasons, not on the record)
  const lTid = r ? Number(r.teacher_id) || null : null; const lDay = r ? r.date : null;
  const [late, setLate] = useState(null); // { reason, notes } as loaded
  const [lateReason, setLateReason] = useState('');
  useEffect(() => {
    let off = false; setLate(null); setLateReason('');
    if (!lTid || !/^\d{4}-\d{2}-\d{2}$/.test(lDay || '')) return undefined;
    (async () => {
      const d = await call('late:day', { date: lDay });
      const x = d.rows.find((y) => y.teacher_id === lTid);
      if (!off) { const v = { reason: (x && x.reason) || '', notes: (x && x.notes) || '' }; setLate(v); setLateReason(v.reason); }
    })().catch(() => {});
    return () => { off = true; };
  }, [lTid, lDay, call]);
  if (!r) return null;
  const isNew = !r.id && !existing;
  const save = async () => {
    setBusy(true);
    try {
      const payload = { date: r.date, check_in: r.ci || null, check_out: r.co || null, notes: r.notes };
      if (r.early_reason !== undefined) payload.early_reason = r.early_reason || '';
      const why = reason.trim() || t('a_defaultReason');
      if (r.id) await call('attendance:update', r.id, payload, why);
      else if (existing) await call('attendance:update', existing.id, { ...payload, notes: r.notes || existing.notes }, why);
      else await call('attendance:add', { ...payload, teacher_id: Number(r.teacher_id) }, why);
      if (late && lTid && lateReason !== late.reason) await call('late:set', { date: r.date, teacher_ids: [lTid], reason: lateReason, notes: late.notes });
      toast(t('saved')); onSaved();
    } catch (_) { /* shown */ } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={r.id ? `${t('a_edit')} — ${r.name}` : t('a_add')} icon={r.id ? Pencil : Plus}
      footer={<><Button variant="ghost" onClick={onClose}>{t('cancel')}</Button><Button loading={busy} disabled={(!r.id && !r.teacher_id) || (!r.ci && !r.co)} onClick={save}>{t('save')}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        {!r.id && (
          <Field label={t('teacher')} required className="col-span-2">
            <Select value={r.teacher_id} onChange={(e) => setR({ ...r, teacher_id: e.target.value })}>
              <option value="">{t('selectTeacher')}</option>
              {teachers.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.personal_no}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t('date')} required className="col-span-2"><Input type="date" value={r.date} onChange={(e) => setR({ ...r, date: e.target.value })} /></Field>
        {existing && !isNew && (
          <div className="col-span-2 rounded-xl bg-gold-50 px-3 py-2 text-xs font-medium text-gold-700 dark:bg-gold-400/10 dark:text-gold-300">
            {t('a_hasRecord', { t: `${hm(existing.check_in)} – ${hm(existing.check_out)}` })}
          </div>
        )}
        <Field label={t('check_in')}><Input type="time" value={r.ci} onChange={(e) => setR({ ...r, ci: e.target.value })} /></Field>
        <Field label={t('check_out')}><Input type="time" value={r.co} onChange={(e) => setR({ ...r, co: e.target.value })} /></Field>
        {r.ci && (
          <Field label={t('a_lateReason')} className="col-span-2">
            <Select value={lateReason} disabled={!late} onChange={(e) => setLateReason(e.target.value)}>
              <option value="">{t('a_none')}</option>
              {[...new Set([...LATE_REASONS, ...(lateReason ? [lateReason] : [])])].map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </Field>
        )}
        {r.co && (
          <Field label={t('a_earlyReason')} className="col-span-2">
            <Select value={(r.early_reason !== undefined ? r.early_reason : (existing && existing.early_reason)) || ''} onChange={(e) => setR({ ...r, early_reason: e.target.value })}>
              <option value="">{t('a_none')}</option>
              {[...new Set([...EARLY_REASONS, ...(r.early_reason ? [r.early_reason] : [])])].map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t('notes')} className="col-span-2"><Input value={r.notes || ''} onChange={(e) => setR({ ...r, notes: e.target.value })} /></Field>
        <Field label={t('a_reasonOpt')} className="col-span-2"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('a_reasonOptPh')} /></Field>
      </div>
    </Modal>
  );
}
