import { useCallback, useEffect, useState } from 'react';
import { UserCheck, LogOut, RefreshCw } from 'lucide-react';
import { useApp } from '../lib/app';
import DataTable from '../components/DataTable';
import { PageHeader, Button, ConfirmDialog, Stat } from '../components/ui';
import { fmtTime12, dur, durLong } from '../lib/format';

export default function PresentNow() {
  const { t, call, toast, lang } = useApp();
  const [rows, setRows] = useState([]);
  const [out, setOut] = useState(null);
  const load = useCallback(async () => setRows(await call('attendance:presentNow')), [call]);
  useEffect(() => { load(); const i = setInterval(load, 30000); return () => clearInterval(i); }, [load]);
  const now = new Date();
  const nowHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const columns = [
    { key: 'personal_no', label: t('personal_no'), type: 'text-id', render: (r) => <span className="font-mono">{r.personal_no}</span> },
    { key: 'name', label: t('teacher'), align: 'start', render: (r) => <span className="flex items-center gap-2 font-semibold"><span className="size-2 animate-pulse rounded-full bg-ok-500" />{r.name}</span> },
    { key: 'subject', label: t('subject') },
    { key: 'group_name', label: t('group_name') },
    { key: 'school', label: t('school'), defaultHidden: true },
    { key: 'check_in', label: t('p_since'), value: (r) => fmtTime12(r.check_in, lang) },
    { key: 'minutes', label: t('p_elapsed'), value: (r) => r.minutes, exportValue: (r) => dur(r.minutes), render: (r) => <span className="font-semibold tabular-nums">{dur(r.minutes)}</span> },
    { key: 'dayMinutes', label: t('kiosk_dayTotal'), value: (r) => r.dayMinutes, exportValue: (r) => dur(r.dayMinutes), render: (r) => dur(r.dayMinutes) },
    { key: '_a', label: t('actions'), noSort: true, noExport: true, render: (r) => <Button size="sm" variant="danger" icon={LogOut} onClick={() => setOut(r)}>{t('p_checkout')}</Button> },
  ];
  return (
    <div>
      <PageHeader title={t('p_title')} icon={UserCheck} actions={<Button variant="outline" size="sm" icon={RefreshCw} onClick={load}>{t('refresh')}</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat tone="navy" label={t('k_in')} value={rows.length} icon={UserCheck} />
        <Stat label={t('k_todayHours')} value={durLong(rows.reduce((s, r) => s + r.minutes, 0), lang)} />
      </div>
      <DataTable id="present" columns={columns} rows={rows} emptyText={t('p_empty')} exportInfo={{ title: t('r_present'), fileName: 'present-now' }} />
      <ConfirmDialog open={!!out} onClose={() => setOut(null)} requireReason title={`${t('p_closeNow')} — ${out ? out.name : ''}`} message={`${t('check_out')}: ${nowHm}`}
        onConfirm={async (reason) => { await call('attendance:update', out.id, { check_out: nowHm }, reason); toast(t('done')); load(); }} />
    </div>
  );
}
