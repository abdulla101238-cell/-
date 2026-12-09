import { useCallback, useEffect, useState } from 'react';
import { History, Eye } from 'lucide-react';
import { useApp } from '../lib/app';
import DataTable from '../components/DataTable';
import { PageHeader, Field, Input, Modal, IconButton, Badge, Select } from '../components/ui';
import { fmtDateTime, todayStr, addDays } from '../lib/format';

const ACTIONS_AR = {
  'attendance.add': 'إضافة سجل حضور', 'attendance.update': 'تعديل سجل حضور', 'attendance.delete': 'حذف سجل حضور',
  'teacher.create': 'إضافة معلم', 'teacher.update': 'تعديل معلم', 'teacher.delete': 'حذف معلم', 'teacher.disable': 'تعطيل معلم', 'teacher.enable': 'تفعيل معلم', 'teacher.import': 'استيراد معلمين',
  'cycle.create': 'إنشاء دورة', 'cycle.update': 'تعديل دورة', 'cycle.archive': 'أرشفة دورة', 'cycle.restore': 'استعادة دورة', 'cycle.delete': 'حذف دورة', 'cycle.set_current': 'تعيين الدورة الحالية', 'cycle.participants': 'تعديل المشاركين',
  'settings.update': 'تعديل الإعدادات', 'admin.create': 'إضافة مسؤول', 'admin.update': 'تعديل مسؤول', 'admin.password': 'تغيير كلمة مرور', 'admin.login': 'تسجيل دخول', 'admin.logout': 'تسجيل خروج',
  'backup.create': 'نسخة احتياطية', 'backup.export': 'تصدير نسخة', 'backup.restore': 'استعادة نسخة', 'report.export_excel': 'تصدير Excel', 'report.export_pdf': 'تصدير PDF',
};
const tone = (a) => (a.endsWith('delete') ? 'red' : a.endsWith('update') || a.includes('password') ? 'gold' : a.endsWith('create') || a.endsWith('add') ? 'green' : 'navy');
const FIELD_AR = { check_in: 'الحضور', check_out: 'الانصراف', date: 'التاريخ', status: 'الحالة', notes: 'ملاحظات', teacher: 'المعلم', name: 'الاسم', personal_no: 'الرقم الشخصي', school: 'المدرسة', subject: 'المادة', group_name: 'المجموعة', phone: 'الهاتف', active: 'نشط' };

export default function Audit() {
  const { t, call, lang } = useApp();
  const [f, setF] = useState({ from: addDays(todayStr(), -30), to: todayStr(), action: '' });
  const [rows, setRows] = useState([]);
  const [view, setView] = useState(null);
  const load = useCallback(async () => setRows(await call('audit:list', { ...f, limit: 5000 })), [call, f]);
  useEffect(() => { load(); }, [load]);
  const actionLabel = (a) => (lang === 'en' ? a : ACTIONS_AR[a] || a);
  const summarize = (d) => (d ? Object.entries(d).filter(([k]) => !['id', 'created_at', 'updated_at', 'deleted', 'teacher_id', 'cycle_id', 'password_hash'].includes(k)).map(([k, v]) => `${lang === 'en' ? k : FIELD_AR[k] || k}: ${v ?? '—'}`).join(' | ') : '');
  const columns = [
    { key: 'created_at', label: t('date'), value: (r) => r.created_at, exportValue: (r) => fmtDateTime(r.created_at, lang), render: (r) => <span className="tabular-nums">{fmtDateTime(r.created_at, lang)}</span> },
    { key: 'admin_name', label: t('au_admin'), render: (r) => <span className="font-semibold">{r.admin_name || '—'}</span> },
    { key: 'action', label: t('au_action'), value: (r) => actionLabel(r.action), render: (r) => <Badge tone={tone(r.action)}>{actionLabel(r.action)}</Badge> },
    { key: 'subject', label: t('teacher'), value: (r) => (r.after_data && (r.after_data.teacher || r.after_data.name)) || (r.before_data && (r.before_data.teacher || r.before_data.name)) || '' },
    { key: 'reason', label: t('reason'), align: 'start', className: 'max-w-xs truncate' },
    { key: 'before', label: t('au_before'), defaultHidden: true, value: (r) => summarize(r.before_data) },
    { key: 'after', label: t('au_after'), defaultHidden: true, value: (r) => summarize(r.after_data) },
    { key: '_v', label: '', noSort: true, noExport: true, render: (r) => ((r.before_data || r.after_data) ? <IconButton icon={Eye} onClick={() => setView(r)} /> : null) },
  ];
  const keys = view ? [...new Set([...Object.keys(view.before_data || {}), ...Object.keys(view.after_data || {})])].filter((k) => !['password_hash'].includes(k)) : [];
  return (
    <div>
      <PageHeader title={t('au_title')} icon={History} />
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <Field label={t('from')}><Input type="date" className="w-40" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
        <Field label={t('to')}><Input type="date" className="w-40" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
        <Field label={t('au_action')}>
          <Select className="w-52" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })}>
            <option value="">{t('all')}</option>
            {['attendance', 'teacher', 'cycle', 'settings', 'admin', 'backup', 'report'].map((a) => <option key={a} value={a}>{lang === 'en' ? a : { attendance: 'سجلات الحضور', teacher: 'المعلمون', cycle: 'الدورات', settings: 'الإعدادات', admin: 'المسؤولون', backup: 'النسخ الاحتياطي', report: 'التقارير' }[a]}</option>)}
          </Select>
        </Field>
      </div>
      <DataTable id="audit" columns={columns} rows={rows} exportInfo={{ title: t('au_title'), fileName: 'audit-log' }} />
      <Modal open={!!view} onClose={() => setView(null)} size="lg" title={view ? `${actionLabel(view.action)} — ${fmtDateTime(view.created_at, lang)}` : ''} icon={History}>
        {view && (
          <>
            <div className="mb-3 flex flex-wrap gap-2 text-sm"><Badge>{t('au_admin')}: {view.admin_name}</Badge>{view.reason && <Badge tone="gold">{t('reason')}: {view.reason}</Badge>}</div>
            <table className="w-full text-sm">
              <thead><tr className="bg-navy-50 dark:bg-navy-950"><th className="p-2 text-start">{t('au_entity')}</th><th className="p-2">{t('au_before')}</th><th className="p-2">{t('au_after')}</th></tr></thead>
              <tbody>
                {keys.map((k) => {
                  const b = view.before_data ? view.before_data[k] : undefined; const a = view.after_data ? view.after_data[k] : undefined;
                  const changed = JSON.stringify(b) !== JSON.stringify(a);
                  return (
                    <tr key={k} className={`border-t border-navy-100 dark:border-navy-800 ${changed && view.before_data && view.after_data ? 'bg-gold-50 dark:bg-gold-400/10' : ''}`}>
                      <td className="p-2 font-semibold">{lang === 'en' ? k : FIELD_AR[k] || k}</td>
                      <td className="p-2 text-center text-bad-500">{b === undefined ? '' : String(typeof b === 'object' && b !== null ? JSON.stringify(b) : b ?? '—')}</td>
                      <td className="p-2 text-center text-ok-600">{a === undefined ? '' : String(typeof a === 'object' && a !== null ? JSON.stringify(a) : a ?? '—')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </Modal>
    </div>
  );
}
