import { useCallback, useEffect, useState } from 'react';
import { Settings as Cog, Image, Monitor, SlidersHorizontal, Cpu, ShieldCheck, Users, Save, Plus, KeyRound } from 'lucide-react';
import { useApp } from '../lib/app';
import { api } from '../lib/api';
import { PageHeader, Button, Field, Input, Toggle, Modal, Badge, Spinner, OrgLogo } from '../components/ui';
import { fmtDateTime } from '../lib/format';

export default function Settings() {
  const { t, call, toast, refreshPublic, admin, lang } = useApp();
  const [s, setS] = useState(null);
  const [info, setInfo] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [pw, setPw] = useState(null);
  const [newAdmin, setNewAdmin] = useState(null);
  const [kiosk, setKiosk] = useState(false);
  const load = useCallback(async () => {
    setS(await call('settings:get'));
    setAdmins(await call('admins:list'));
    setInfo(await api('app:info'));
    setKiosk((await api('kiosk:state')).kiosk);
  }, [call]);
  useEffect(() => { load(); }, [load]);
  if (!s) return <Spinner />;
  const set = (k, v) => setS({ ...s, [k]: v });
  const save = async () => {
    const { language, theme, ...rest } = s; // language & theme are changed from the top bar
    await call('settings:set', rest);
    toast(t('saved')); refreshPublic();
  };
  const pick = async (k) => { const d = await call('settings:pickLogo'); if (d) set(k, d); };
  const num = (k) => ({ type: 'number', min: 0, value: s[k], onChange: (e) => set(k, Number(e.target.value)) });

  return (
    <div className="space-y-5">
      <PageHeader title={t('s_title')} icon={Cog} actions={<Button icon={Save} onClick={save}>{t('save')}</Button>} />

      <Section icon={Image} title={t('s_identity')}>
        <div className="grid gap-3 md:grid-cols-2">
          {[['systemName', 's_systemName'], ['schoolName', 's_schoolName'], ['committeeName', 's_committee'], ['ministryName', 's_ministry'], ['welcomeMessage', 's_welcome']].map(([k, l]) => (
            <div key={k} className="contents">
              <Field label={`${t(l)} ${t('s_ar')}`}><Input value={s[k] || ''} onChange={(e) => set(k, e.target.value)} /></Field>
              <Field label={`${t(l)} ${t('s_en')}`}><Input dir="ltr" value={s[`${k}En`] || ''} onChange={(e) => set(`${k}En`, e.target.value)} /></Field>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {[['ministryLogo', 's_ministryLogo'], ['schoolLogo', 's_schoolLogo']].map(([k, l]) => (
            <div key={k} className="flex items-center gap-4 rounded-2xl border border-dashed border-navy-200 p-4 dark:border-navy-700">
              <div className="flex size-20 items-center justify-center rounded-xl bg-navy-50 dark:bg-navy-950"><OrgLogo src={s[k]} size={64} fallback={false} />{!s[k] && <Image className="size-6 text-navy-300" />}</div>
              <div className="flex-1">
                <div className="mb-2 text-sm font-semibold">{t(l)}</div>
                <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => pick(k)}>{t('s_choose')}</Button>{s[k] && <Button size="sm" variant="dangerGhost" onClick={() => set(k, null)}>{t('s_remove')}</Button>}</div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Section icon={Monitor} title={t('s_kiosk')}>
          <Toggle label={t('s_sound')} checked={!!s.sound} onChange={(v) => set('sound', v)} />
          <Toggle label={t('s_showDuration')} checked={!!s.showDuration} onChange={(v) => set('showDuration', v)} />
          <Toggle label={t('s_kioskStart')} hint={t('s_kioskHint')} checked={!!s.kioskOnStart} onChange={(v) => set('kioskOnStart', v)} />
          <Toggle label={t('kioskMode')} checked={kiosk} onChange={async (v) => setKiosk(await call('kiosk:set', v))} />
          <Field label={t('s_resetSec')} className="mt-2"><Input {...num('successResetSec')} /></Field>
        </Section>
        <Section icon={SlidersHorizontal} title={t('s_rules')}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('s_idMin')}><Input {...num('idMinLen')} /></Field>
            <Field label={t('s_idMax')}><Input {...num('idMaxLen')} /></Field>
            <Field label={t('s_gap')}><Input {...num('minActionGapSec')} /></Field>
            <Field label={t('s_idle')}><Input {...num('adminIdleMin')} /></Field>
          </div>
        </Section>
        <Section icon={Cpu} title={t('s_system')}>
          <Toggle label={t('s_autoStart')} checked={!!s.autoStart} onChange={(v) => set('autoStart', v)} />
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Field label={t('s_backupHours')}><Input {...num('autoBackupHours')} /></Field>
            <Field label={t('s_backupKeep')}><Input {...num('backupKeep')} /></Field>
          </div>
          {info && <div className="mt-4 space-y-1 rounded-xl bg-navy-50/60 p-3 text-xs dark:bg-navy-950/40">
            <div>{t('s_version')}: <b>{info.version}</b></div>
            <div>{t('s_dataDir')}: <span className="font-mono" dir="ltr">{info.dataDir}</span></div>
          </div>}
        </Section>
        <Section icon={ShieldCheck} title={t('s_security')}>
          <Button variant="outline" icon={KeyRound} onClick={() => setPw({ self: true })}>{t('s_changePassword')}</Button>
          <div className="mt-4 flex items-center justify-between"><h4 className="flex items-center gap-2 text-sm font-bold"><Users className="size-4 text-gold-500" />{t('s_admins')}</h4><Button size="sm" icon={Plus} onClick={() => setNewAdmin({ full_name: '', username: '', password: '' })}>{t('s_addAdmin')}</Button></div>
          <div className="mt-2 divide-y divide-navy-100 dark:divide-navy-800">
            {admins.map((a) => (
              <div key={a.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="flex size-8 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-400">{a.full_name[0]}</div>
                <div className="flex-1"><div className="font-semibold">{a.full_name} <span className="font-mono text-xs text-navy-400">@{a.username}</span></div><div className="text-[11px] text-navy-400">{t('s_lastLogin')}: {a.last_login ? fmtDateTime(a.last_login, lang) : '—'}</div></div>
                <Badge tone={a.active ? 'green' : 'red'}>{a.active ? t('active') : t('inactive')}</Badge>
                {a.id !== admin.id && <>
                  <Button size="sm" variant="ghost" onClick={() => setPw({ id: a.id, name: a.full_name })}>{t('s_resetPassword')}</Button>
                  <Button size="sm" variant="ghost" onClick={async () => { await call('admins:update', a.id, { active: !a.active }); load(); }}>{a.active ? t('disable') : t('enable')}</Button>
                </>}
              </div>
            ))}
          </div>
        </Section>
      </div>

      <PasswordDialog data={pw} onClose={() => setPw(null)} />
      <Modal open={!!newAdmin} onClose={() => setNewAdmin(null)} title={t('s_addAdmin')} size="sm" icon={Users}
        footer={<><Button variant="ghost" onClick={() => setNewAdmin(null)}>{t('cancel')}</Button><Button onClick={async () => { await call('admins:create', newAdmin); toast(t('saved')); setNewAdmin(null); load(); }}>{t('save')}</Button></>}>
        {newAdmin && <div className="space-y-3">
          <Field label={t('fullName')} required><Input value={newAdmin.full_name} onChange={(e) => setNewAdmin({ ...newAdmin, full_name: e.target.value })} /></Field>
          <Field label={t('username')} required><Input dir="ltr" value={newAdmin.username} onChange={(e) => setNewAdmin({ ...newAdmin, username: e.target.value })} /></Field>
          <Field label={t('password')} required><Input type="password" value={newAdmin.password} onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  );
}

function Section({ icon: Icon, title, children }) {
  return (
    <div className="card p-5">
      <h3 className="mb-3 flex items-center gap-2 font-bold"><Icon className="size-4 text-gold-500" />{title}</h3>
      {children}
    </div>
  );
}

function PasswordDialog({ data, onClose }) {
  const { t, call, toast } = useApp();
  const [v, setV] = useState({});
  useEffect(() => setV({}), [data]);
  if (!data) return null;
  const mismatch = v.n && v.n !== v.c;
  const submit = async () => {
    if (data.self) await call('auth:changePassword', { oldPassword: v.o, newPassword: v.n });
    else await call('admins:update', data.id, { password: v.n });
    toast(t('saved')); onClose();
  };
  return (
    <Modal open onClose={onClose} size="sm" icon={KeyRound} title={data.self ? t('s_changePassword') : `${t('s_resetPassword')} — ${data.name}`}
      footer={<><Button variant="ghost" onClick={onClose}>{t('cancel')}</Button><Button disabled={!v.n || mismatch || (data.self && !v.o)} onClick={submit}>{t('save')}</Button></>}>
      <div className="space-y-3">
        {data.self && <Field label={t('s_oldPassword')}><Input type="password" value={v.o || ''} onChange={(e) => setV({ ...v, o: e.target.value })} /></Field>}
        <Field label={t('s_newPassword')}><Input type="password" value={v.n || ''} onChange={(e) => setV({ ...v, n: e.target.value })} /></Field>
        <Field label={t('confirmPassword')}><Input type="password" value={v.c || ''} onChange={(e) => setV({ ...v, c: e.target.value })} /></Field>
        {mismatch && <div className="text-xs text-bad-500">{t('passwordMismatch')}</div>}
      </div>
    </Modal>
  );
}
