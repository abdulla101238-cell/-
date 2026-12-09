import { useCallback, useEffect, useState } from 'react';
import { Users, UserPlus, FileUp, FileDown, Pencil, Trash2, Ban, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { useApp } from '../lib/app';
import DataTable from '../components/DataTable';
import { PageHeader, Button, Modal, Field, Input, Textarea, Badge, IconButton, ConfirmDialog, Segmented, Toggle } from '../components/ui';

const empty = { personal_no: '', name: '', school: '', subject: '', group_name: '', phone: '', notes: '', in_cycle: true };

export default function Teachers() {
  const { t, call, toast, lang, pub } = useApp();
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [opts, setOpts] = useState({ schools: [], subjects: [], groups: [] });

  const load = useCallback(async () => {
    setRows(await call('teachers:list', { active: filter === 'all' ? undefined : filter === 'active' }));
    setOpts(await call('stats:filterOptions'));
  }, [call, filter]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    const { id, ...d } = form;
    if (id) await call('teachers:update', id, d);
    else await call('teachers:create', d, { addToCurrent: d.in_cycle });
    toast(t('saved')); setForm(null); load();
  };

  const columns = [
    { key: 'personal_no', label: t('personal_no'), type: 'text-id', render: (r) => <span className="font-mono font-semibold tabular-nums">{r.personal_no}</span> },
    { key: 'name', label: t('name'), align: 'start', render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'school', label: t('school') },
    { key: 'subject', label: t('subject') },
    { key: 'group_name', label: t('group_name') },
    { key: 'phone', label: t('phone'), defaultHidden: true },
    { key: 'in_cycle', label: t('in_cycle'), value: (r) => (r.in_cycle ? t('yes') : t('no')), render: (r) => (r.in_cycle ? <Badge tone="green">{t('yes')}</Badge> : <Badge tone="gray">{t('no')}</Badge>) },
    { key: 'records', label: t('records'), type: 'number' },
    { key: 'active', label: t('status'), value: (r) => (r.active ? t('active') : t('inactive')), render: (r) => (r.active ? <Badge tone="green">{t('active')}</Badge> : <Badge tone="red">{t('inactive')}</Badge>) },
    { key: 'notes', label: t('notes'), defaultHidden: true },
    {
      key: '_a', label: t('actions'), noSort: true, noExport: true, render: (r) => (
        <div className="flex justify-center gap-0.5">
          <IconButton icon={Pencil} title={t('edit')} onClick={() => setForm({ ...empty, ...r, in_cycle: !!r.in_cycle })} />
          {r.active
            ? <IconButton icon={Ban} title={t('disable')} className="text-gold-600" onClick={() => setConfirm({ kind: 'disable', row: r })} />
            : <IconButton icon={CheckCircle2} title={t('enable')} className="text-ok-500" onClick={async () => { await call('teachers:setActive', r.id, true, null); load(); }} />}
          <IconButton icon={Trash2} title={t('delete')} variant="dangerGhost" onClick={() => setConfirm({ kind: 'delete', row: r })} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title={t('t_title')} icon={Users} subtitle={`${rows.length} ${t('t_count')}`}
        actions={<>
          <Button variant="outline" icon={FileDown} onClick={() => call('teachers:template', lang)}>{t('t_template')}</Button>
          <Button variant="outline" icon={FileUp} onClick={() => setImportOpen(true)}>{t('t_import')}</Button>
          <Button icon={UserPlus} onClick={() => setForm({ ...empty, in_cycle: !!(pub && pub.currentCycle) })}>{t('t_add')}</Button>
        </>} />
      <DataTable id="teachers" columns={columns} rows={rows}
        toolbar={<Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: t('all') }, { value: 'active', label: t('t_activeOnly') }, { value: 'disabled', label: t('t_disabledOnly') }]} />}
        exportInfo={{ title: t('t_title'), fileName: 'teachers' }} />

      <Modal open={!!form} onClose={() => setForm(null)} title={form && form.id ? t('t_edit') : t('t_add')} icon={UserPlus}
        footer={<><Button variant="ghost" onClick={() => setForm(null)}>{t('cancel')}</Button><Button onClick={save}>{t('save')}</Button></>}>
        {form && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('personal_no')} required><Input dir="ltr" inputMode="numeric" value={form.personal_no} onChange={(e) => setForm({ ...form, personal_no: e.target.value })} autoFocus /></Field>
            <Field label={t('name')} required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label={t('school')}><Input list="dl-schools" value={form.school || ''} onChange={(e) => setForm({ ...form, school: e.target.value })} /></Field>
            <Field label={t('subject')}><Input list="dl-subjects" value={form.subject || ''} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
            <Field label={t('group_name')}><Input list="dl-groups" value={form.group_name || ''} onChange={(e) => setForm({ ...form, group_name: e.target.value })} /></Field>
            <Field label={t('phone')}><Input dir="ltr" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label={t('notes')} className="col-span-2"><Textarea value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            {pub && pub.currentCycle && <div className="col-span-2"><Toggle label={`${t('in_cycle')}: ${pub.currentCycle.name}`} checked={!!form.in_cycle} onChange={(v) => setForm({ ...form, in_cycle: v })} /></div>}
            <datalist id="dl-schools">{opts.schools.map((x) => <option key={x} value={x} />)}</datalist>
            <datalist id="dl-subjects">{opts.subjects.map((x) => <option key={x} value={x} />)}</datalist>
            <datalist id="dl-groups">{opts.groups.map((x) => <option key={x} value={x} />)}</datalist>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} danger
        title={confirm && (confirm.kind === 'delete' ? t('t_confirmDelete') : t('t_disableQ'))}
        message={confirm && `${confirm.row.name} — ${confirm.row.personal_no}`}
        requireReason confirmText={confirm && (confirm.kind === 'delete' ? t('delete') : t('disable'))}
        onConfirm={async (reason) => {
          if (confirm.kind === 'delete') await call('teachers:delete', confirm.row.id, reason);
          else await call('teachers:setActive', confirm.row.id, false, reason);
          toast(t('done')); load();
        }} />

      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} onDone={load} />
    </div>
  );
}

function ImportModal({ open, onClose, onDone }) {
  const { t, call, toast, pub } = useApp();
  const [data, setData] = useState(null);
  const [mode, setMode] = useState('skip');
  const [addCycle, setAddCycle] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setData(null); }, [open]);
  const pick = async () => { const r = await call('teachers:importPick'); if (r) setData(r); };
  const commit = async () => {
    setBusy(true);
    try {
      const r = await call('teachers:importCommit', data.raw, { mode, addToCurrent: addCycle });
      toast(t('imp_result', r)); onDone(); onClose();
    } finally { setBusy(false); }
  };
  const tone = { new: 'green', exists: 'blue', duplicate_in_file: 'gold' };
  return (
    <Modal open={open} onClose={onClose} size="xl" title={t('imp_title')} icon={FileSpreadsheet}
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        {data && <Button icon={FileUp} loading={busy} onClick={commit} disabled={!data.summary.new && !(mode === 'update' && data.summary.exists) && !(addCycle && data.summary.exists)}>{t('imp_commit')}</Button>}
      </>}>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 p-4 dark:border-navy-700 dark:bg-navy-950/40">
        <Button icon={FileUp} onClick={pick}>{t('imp_pick')}</Button>
        <Button variant="outline" icon={FileDown} onClick={() => call('teachers:template')}>{t('t_template')}</Button>
        <p className="flex-1 text-xs text-navy-500 dark:text-navy-300">{t('imp_hint')}</p>
      </div>
      {data && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{data.file}</span>
            <Badge tone="green">{t('imp_new')}: {data.summary.new}</Badge>
            <Badge tone="blue">{t('imp_exists')}: {data.summary.exists}</Badge>
            <Badge tone="gold">{t('imp_dupFile')}: {data.summary.duplicate_in_file}</Badge>
            <Badge tone="red">{t('imp_invalid')}: {data.summary.invalid}</Badge>
          </div>
          <div className="mb-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-navy-50/60 p-3 dark:bg-navy-950/40">
              <div className="label">{t('imp_mode')}</div>
              <Segmented value={mode} onChange={setMode} options={[{ value: 'skip', label: t('imp_skip') }, { value: 'update', label: t('imp_update') }]} />
            </div>
            {pub && pub.currentCycle && <div className="rounded-xl bg-navy-50/60 px-3 dark:bg-navy-950/40"><Toggle label={t('imp_addCycle')} hint={pub.currentCycle.name} checked={addCycle} onChange={setAddCycle} /></div>}
          </div>
          <div className="max-h-[45vh] overflow-auto rounded-xl border border-navy-100 dark:border-navy-800">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-navy-50 text-xs dark:bg-navy-950">
                <tr>{['line', 'personal_no', 'name', 'school', 'subject', 'group_name', 'status'].map((k) => <th key={k} className="px-3 py-2">{t(k)}</th>)}</tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.line} className="border-t border-navy-100 dark:border-navy-800">
                    <td className="px-3 py-1.5 text-center text-navy-400">{r.line}</td>
                    <td className="px-3 py-1.5 text-center font-mono">{r.personal_no}</td>
                    <td className="px-3 py-1.5">{r.name}</td>
                    <td className="px-3 py-1.5 text-center">{r.school}</td>
                    <td className="px-3 py-1.5 text-center">{r.subject}</td>
                    <td className="px-3 py-1.5 text-center">{r.group_name}</td>
                    <td className="px-3 py-1.5 text-center"><Badge tone={tone[r.status] || 'red'}>{t(`st_${r.status}`, { n: r.duplicateOf })}{r.existing ? ` (${r.existing.name})` : ''}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
