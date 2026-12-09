import { useCallback, useEffect, useState } from 'react';
import { DatabaseBackup, Save, FolderOpen, Upload, Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { useApp } from '../lib/app';
import { pickFile, native } from '../lib/api';
import { PageHeader, Button, Modal, Field, Input, Badge, Empty } from '../components/ui';
import { fmtDateTime } from '../lib/format';

export default function Backup() {
  const { t, call, toast, lang, setAdmin, refreshPublic } = useApp();
  const [data, setData] = useState({ list: [], dir: '' });
  const [restore, setRestore] = useState(null);
  const [exp, setExp] = useState(false);
  const [imp, setImp] = useState(null);
  const [dev, setDev] = useState(null);
  useEffect(() => { if (native()) native().getDevice().then(setDev); }, []);
  const load = useCallback(async () => setData(await call('backup:list')), [call]);
  useEffect(() => { load(); }, [load]);
  const afterRestore = async () => { toast(t('b_restored')); await refreshPublic(); setAdmin(null); };
  return (
    <div>
      <PageHeader title={t('b_title')} icon={DatabaseBackup}
        actions={<>
          <Button icon={Save} onClick={async () => { await call('backup:create'); toast(t('done')); load(); }}>{t('b_create')}</Button>
          <Button variant="gold" icon={Download} onClick={() => setExp(true)}>{t('b_export')}</Button>
          <Button variant="outline" icon={Upload} onClick={async () => { const f = await pickFile('.rasd,.rbk'); if (f) setImp(f); }}>{t('b_import')}</Button>
        </>} />
      <div className="card mb-5 flex items-start gap-3 p-4 text-sm text-navy-600 dark:text-navy-200">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-ok-500" /><p>{t('b_info')}</p>
      </div>
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-navy-100 p-4 dark:border-navy-800">
          <div><div className="font-bold">{t('b_local')}</div>{data.dir && <div className="font-mono text-xs text-navy-400" dir="ltr">{data.dir}</div>}</div>
          {native() && dev && dev.isServer && <Button variant="outline" size="sm" icon={FolderOpen} onClick={() => native().openDataFolder()}>{t('b_folder')}</Button>}
        </div>
        {data.list.length ? (
          <table className="w-full text-sm">
            <thead className="bg-navy-50 text-xs text-navy-500 dark:bg-navy-950"><tr><th className="p-3 text-start">{t('b_created')}</th><th>{t('b_kind')}</th><th>{t('b_size')}</th><th /></tr></thead>
            <tbody>
              {data.list.map((b) => (
                <tr key={b.name} className="border-t border-navy-100 dark:border-navy-800">
                  <td className="p-3"><div className="font-semibold tabular-nums">{fmtDateTime(b.created, lang)}</div><div className="font-mono text-[11px] text-navy-400" dir="ltr">{b.name}</div></td>
                  <td className="text-center"><Badge tone={b.kind === 'manual' ? 'gold' : 'navy'}>{t(`b_kind_${b.kind.replace(/\d+$/, '')}`)}</Badge></td>
                  <td className="text-center tabular-nums">{(b.size / 1024).toFixed(1)} KB</td>
                  <td className="p-2 text-end"><Button size="sm" variant="outline" icon={RotateCcw} onClick={() => setRestore(b)}>{t('b_restore')}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text={t('noData')} />}
      </div>

      <PasswordModal open={!!restore} title={`${t('b_restore')} — ${restore ? fmtDateTime(restore.created, lang) : ''}`} message={t('b_restoreQ')}
        fields={[{ key: 'pw', label: t('b_yourPassword') }]} onClose={() => setRestore(null)} danger
        onSubmit={async (v) => { await call('backup:restoreLocal', restore.name, v.pw); await afterRestore(); }} />
      <PasswordModal open={exp} title={t('b_export')} message={t('b_filePasswordHint')} confirmPw
        fields={[{ key: 'pw', label: t('b_filePassword') }]} onClose={() => setExp(false)}
        onSubmit={async (v) => { const f = await call('backup:exportPortable', v.pw); if (f) toast(t('done')); }} />
      <PasswordModal open={!!imp} title={`${t('b_import')}${imp ? ` — ${imp.name}` : ''}`} message={t('b_restoreQ')} danger
        fields={[{ key: 'filePw', label: t('b_filePassword') }, { key: 'pw', label: t('b_yourPassword') }]} onClose={() => setImp(null)}
        onSubmit={async (v) => { const r = await call('backup:importPortable', { base64: imp.base64, password: v.filePw, adminPassword: v.pw }); if (r) await afterRestore(); }} />
    </div>
  );
}

function PasswordModal({ open, title, message, fields, onClose, onSubmit, danger, confirmPw }) {
  const { t } = useApp();
  const [v, setV] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setV({}); }, [open]);
  const mismatch = confirmPw && v.pw && v.pw2 !== v.pw;
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" icon={DatabaseBackup}
      footer={<><Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} disabled={fields.some((f) => !v[f.key]) || mismatch}
          onClick={async () => { setBusy(true); try { await onSubmit(v); onClose(); } catch (_) { /* shown */ } finally { setBusy(false); } }}>{t('confirm')}</Button></>}>
      <p className="mb-3 text-sm text-navy-600 dark:text-navy-300">{message}</p>
      <div className="space-y-3">
        {fields.map((f) => <Field key={f.key} label={f.label} required><Input type="password" value={v[f.key] || ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} /></Field>)}
        {confirmPw && <Field label={t('confirmPassword')} required><Input type="password" value={v.pw2 || ''} onChange={(e) => setV({ ...v, pw2: e.target.value })} /></Field>}
        {mismatch && <div className="text-xs text-bad-500">{t('passwordMismatch')}</div>}
      </div>
    </Modal>
  );
}
