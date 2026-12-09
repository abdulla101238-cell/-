import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useApp } from '../lib/app';
import DataTable from '../components/DataTable';
import { PageHeader, Button, Badge, Segmented } from '../components/ui';
import { fmtDateTime } from '../lib/format';

const LABELS = {
  not_found: ['رقم غير مسجل', 'Unregistered number'], inactive: ['حساب معطّل', 'Disabled account'],
  duplicate_checkin: ['تكرار تسجيل حضور', 'Duplicate check-in'], checkout_without_checkin: ['انصراف دون حضور', 'Check-out without check-in'],
};

export default function Alerts() {
  const { t, call, lang, toast } = useApp();
  const [rows, setRows] = useState([]);
  const [mode, setMode] = useState('open');
  const load = useCallback(async () => setRows(await call('kioskEvents:list', { unresolvedOnly: mode === 'open', limit: 2000 })), [call, mode]);
  useEffect(() => { load(); }, [load]);
  const label = (k) => (LABELS[k] ? LABELS[k][lang === 'en' ? 1 : 0] : k);
  const columns = [
    { key: 'created_at', label: t('date'), exportValue: (r) => fmtDateTime(r.created_at, lang), render: (r) => <span className="tabular-nums">{fmtDateTime(r.created_at, lang)}</span> },
    { key: 'type', label: t('status'), value: (r) => label(r.type), render: (r) => <Badge tone={r.type === 'not_found' ? 'red' : 'gold'}>{label(r.type)}</Badge> },
    { key: 'personal_no', label: t('personal_no'), type: 'text-id', render: (r) => <span className="font-mono">{r.personal_no}</span> },
    { key: 'name', label: t('teacher') },
    { key: 'resolved', label: '', noExport: true, noSort: true, render: (r) => (!r.resolved ? <Button size="sm" variant="ghost" icon={CheckCheck} onClick={async () => { await call('kioskEvents:resolve', [r.id]); load(); }}>{t('done')}</Button> : null) },
  ];
  return (
    <div>
      <PageHeader title={t('nav_alerts')} icon={Bell}
        actions={<><Segmented value={mode} onChange={setMode} options={[{ value: 'open', label: lang === 'en' ? 'Unresolved' : 'غير معالجة' }, { value: 'all', label: t('all') }]} />
          <Button variant="outline" icon={CheckCheck} onClick={async () => { await call('kioskEvents:resolve', 'all'); toast(t('done')); load(); }}>{lang === 'en' ? 'Mark all reviewed' : 'تمت مراجعة الكل'}</Button></>} />
      <DataTable id="alerts" columns={columns} rows={rows} exportInfo={{ title: t('nav_alerts'), fileName: 'kiosk-alerts' }} />
    </div>
  );
}
