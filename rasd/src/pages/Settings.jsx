import { useCallback, useEffect, useState } from 'react';
import { Settings as Cog, Image, Monitor, SlidersHorizontal, Cpu, ShieldCheck, Users, Save, Plus, KeyRound, FileText, Wifi, Smartphone, Link2, Unlink, Trash2, AlertTriangle, RotateCcw, MonitorDown } from 'lucide-react';
import { useApp } from '../lib/app';
import { api, pickFile, native } from '../lib/api';
import { PageHeader, Button, Field, Input, Toggle, Modal, Badge, Spinner, OrgLogo, Select } from '../components/ui';
import { fmtDateTime } from '../lib/format';
import WorkHours from '../components/WorkHours';

export default function Settings() {
  const { t, call, toast, refreshPublic, admin, lang } = useApp();
  const [s, setS] = useState(null);
  const [info, setInfo] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [pw, setPw] = useState(null);
  const [newAdmin, setNewAdmin] = useState(null);
  const [kiosk, setKiosk] = useState(false);
  const [net, setNet] = useState(null);
  const [dev, setDev] = useState(null);
  const [wipe, setWipe] = useState(false);
  const nat = native();
  const load = useCallback(async () => {
    setS(await call('settings:get'));
    setAdmins(await call('admins:list'));
    setInfo(await api('app:info'));
    call('network:info').then(setNet).catch(() => {});
    if (nat) { setKiosk(await nat.getKiosk()); setDev(await nat.getDevice()); }
  }, [call, nat]);
  useEffect(() => { load(); }, [load]);
  if (!s) return <Spinner />;
  const set = (k, v) => setS({ ...s, [k]: v });
  const save = async () => {
    const { language, theme, ...rest } = s; // language & theme are changed from the top bar
    await call('settings:set', rest);
    toast(t('saved')); refreshPublic();
  };
  const pick = async (k, maxMb = 2) => {
    const f = await pickFile('image/png,image/jpeg,image/webp');
    if (!f) return;
    if (f.size > maxMb * 1024 * 1024) { toast(lang === 'en' ? `Image is larger than ${maxMb}MB` : `حجم الصورة أكبر من ${maxMb} ميجابايت`, 'error'); return; }
    set(k, f.dataUrl);
  };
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

      <WorkHours />

      <Section icon={FileText} title={t('s_reportHeader')}>
        <p className="mb-3 text-xs text-navy-400">{t('s_reportHeaderHint')}</p>
        <div className="overflow-hidden rounded-xl border border-navy-100 bg-white p-2 dark:border-navy-800">
          <img src={s.reportHeader || './report-assets/letterhead.jpg'} alt="" className="mx-auto max-h-40 w-full object-contain" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" icon={Image} onClick={() => pick('reportHeader', 4)}>{t('s_choose')}</Button>
          {s.reportHeader ? <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => set('reportHeader', null)}>{t('s_defaultHeader')}</Button> : <span className="text-xs text-navy-400">{t('s_defaultHeader')}</span>}
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Field label={`${t('s_principal')} ${t('s_ar')}`}><Input value={s.principalName || ''} onChange={(e) => set('principalName', e.target.value)} /></Field>
          <Field label={`${t('s_principal')} ${t('s_en')}`}><Input dir="ltr" value={s.principalNameEn || ''} onChange={(e) => set('principalNameEn', e.target.value)} /></Field>
          <Field label={`${t('s_principalTitle')} ${t('s_ar')}`}><Input value={s.principalTitle || ''} onChange={(e) => set('principalTitle', e.target.value)} /></Field>
          <Field label={`${t('s_principalTitle')} ${t('s_en')}`}><Input dir="ltr" value={s.principalTitleEn || ''} onChange={(e) => set('principalTitleEn', e.target.value)} /></Field>
        </div>
      </Section>

      <NetworkSection net={net} dev={dev} nat={nat} kiosk={kiosk} setKiosk={setKiosk} setDev={setDev} />

      <div className="grid gap-5 xl:grid-cols-2">
        <Section icon={Monitor} title={t('s_kiosk')}>
          <Toggle label={t('s_sound')} checked={!!s.sound} onChange={(v) => set('sound', v)} />
          <Toggle label={t('s_showDuration')} checked={!!s.showDuration} onChange={(v) => set('showDuration', v)} />
          <Field label={t('s_resetSec')} className="mt-2"><Input {...num('successResetSec')} /></Field>
        </Section>
        <Section icon={SlidersHorizontal} title={t('s_rules')}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('s_gap')}><Input {...num('minActionGapSec')} /></Field>
            <div className="col-span-2 rounded-xl bg-navy-50/60 px-3 py-2 text-xs text-navy-500 dark:bg-navy-950/40">{t('personal_no')}: <b>9</b> {lang === 'en' ? 'digits (fixed)' : 'خانات (ثابت)'}</div>
          </div>
        </Section>
        <Section icon={Cpu} title={t('s_system')}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('s_backupHours')}><Input {...num('autoBackupHours')} /></Field>
            <Field label={t('s_backupKeep')}><Input {...num('backupKeep')} /></Field>
          </div>
          {info && <div className="mt-4 space-y-1 rounded-xl bg-navy-50/60 p-3 text-xs dark:bg-navy-950/40">
            <div>{t('s_version')}: <b>{info.version}</b></div>
            <div>{t('s_dataDir')}: <span className="font-mono" dir="ltr">{info.dataDir}</span></div>
          </div>}
        </Section>
        <Section icon={ShieldCheck} title={t('s_security')}>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={KeyRound} onClick={() => setPw({ self: true })}>{t('s_changePassword')}</Button>
            <Button variant="danger" icon={Trash2} onClick={() => setWipe(true)}>{t('s_wipe')}</Button>
          </div>
          <SessionControls s={s} setS={setS} />
          <div className="mt-4 flex items-center justify-between"><h4 className="flex items-center gap-2 text-sm font-bold"><Users className="size-4 text-gold-500" />{t('s_admins')}</h4><Button size="sm" icon={Plus} onClick={() => setNewAdmin({ full_name: '', username: '', password: '', role: 'full' })}>{t('s_addAdmin')}</Button></div>
          <div className="mt-2 divide-y divide-navy-100 dark:divide-navy-800">
            {admins.map((a) => (
              <div key={a.id} className="flex items-center gap-3 py-2 text-sm">
                <div className="flex size-8 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-gold-400">{a.full_name[0]}</div>
                <div className="flex-1"><div className="font-semibold">{a.full_name} <span className="font-mono text-xs text-navy-400">@{a.username}</span></div><div className="text-[11px] text-navy-400">{t('s_lastLogin')}: {a.last_login ? fmtDateTime(a.last_login, lang) : '—'}</div></div>
                {a.role === 'limited' && <Badge tone="gold">{t('role_limitedShort')}</Badge>}
                <Badge tone={a.active ? 'green' : 'red'}>{a.active ? t('active') : t('inactive')}</Badge>
                {a.id !== admin.id && <>
                  <Button size="sm" variant="ghost" onClick={() => setPw({ id: a.id, name: a.full_name })}>{t('s_resetPassword')}</Button>
                  <Button size="sm" variant="ghost" onClick={async () => { await call('admins:update', a.id, { role: a.role === 'limited' ? 'full' : 'limited' }); toast(t('saved')); load(); }}>{a.role === 'limited' ? t('role_makeFull') : t('role_makeLimited')}</Button>
                  <Button size="sm" variant="ghost" onClick={async () => { await call('admins:update', a.id, { active: !a.active }); load(); }}>{a.active ? t('disable') : t('enable')}</Button>
                </>}
              </div>
            ))}
          </div>
        </Section>
      </div>

      <PasswordDialog data={pw} onClose={() => setPw(null)} />
      <WipeDialog open={wipe} onClose={() => setWipe(false)} onDone={load} />
      <Modal open={!!newAdmin} onClose={() => setNewAdmin(null)} title={t('s_addAdmin')} size="sm" icon={Users}
        footer={<><Button variant="ghost" onClick={() => setNewAdmin(null)}>{t('cancel')}</Button><Button onClick={async () => { await call('admins:create', newAdmin); toast(t('saved')); setNewAdmin(null); load(); }}>{t('save')}</Button></>}>
        {newAdmin && <div className="space-y-3">
          <Field label={t('fullName')} required><Input value={newAdmin.full_name} onChange={(e) => setNewAdmin({ ...newAdmin, full_name: e.target.value })} /></Field>
          <Field label={t('username')} required><Input dir="ltr" value={newAdmin.username} onChange={(e) => setNewAdmin({ ...newAdmin, username: e.target.value })} /></Field>
          <Field label={t('password')} required><Input type="password" value={newAdmin.password} onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })} /></Field>
          <Field label={t('s_role')}>
            <Select value={newAdmin.role || 'full'} onChange={(e) => setNewAdmin({ ...newAdmin, role: e.target.value })}>
              <option value="full">{t('role_full')}</option><option value="limited">{t('role_limited')}</option>
            </Select>
          </Field>
        </div>}
      </Modal>
    </div>
  );
}

function NetworkSection({ net, dev, nat, kiosk, setKiosk, setDev }) {
  const { t, toast } = useApp();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [installEvt, setInstallEvt] = useState(() => window.__installPrompt || null);
  useEffect(() => {
    const f = (e) => { e.preventDefault(); window.__installPrompt = e; setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', f);
    return () => window.removeEventListener('beforeinstallprompt', f);
  }, []);
  const isClient = dev && !dev.isServer;
  return (
    <Section icon={Wifi} title={t('s_network')}>
      <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
        <div className="space-y-3">
          {dev && <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-navy-400">{t('s_thisDevice')}:</span>
            <Badge tone={isClient ? 'blue' : 'gold'}>{isClient ? t('s_clientDevice') : t('s_mainDevice')}</Badge>
            {isClient && <span className="font-mono text-xs" dir="ltr">{dev.serverUrl}</span>}
          </div>}
          {net && <>
            <div className="text-sm font-semibold">{isClient ? t('s_server') : t('s_addresses')}</div>
            <div className="flex flex-wrap gap-2">
              {(isClient ? [{ url: dev.serverUrl }] : net.addresses).map((a) => <span key={a.url} className="chip bg-navy-50 font-mono text-sm dark:bg-navy-950" dir="ltr">{a.url}</span>)}
              {!net.addresses.length && !isClient && <span className="text-xs text-bad-500">—</span>}
            </div>
            <p className="text-xs text-navy-500">{t(net.cloud ? 's_cloudHint' : 's_netHint')}</p>
            {net.clients != null && <div className="text-sm">{t('s_connected')}: <b className="tabular-nums">{net.clients}</b></div>}
            {net.cloud && <div className="flex items-start gap-2 rounded-xl bg-navy-50 p-3 text-xs text-navy-700 dark:bg-navy-950/60 dark:text-navy-100">
              <MonitorDown className="mt-0.5 size-4 shrink-0 text-gold-500" />
              <div className="flex-1"><b>{t('s_desktop')}: </b>{t('s_desktopHint')}
                {installEvt && <div className="mt-2"><Button size="sm" icon={MonitorDown} onClick={async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); setInstallEvt(null); }}>{t('s_desktop')}</Button></div>}
              </div>
            </div>}
            <div className="flex items-start gap-2 rounded-xl bg-gold-50 p-3 text-xs text-navy-700 dark:bg-gold-400/10 dark:text-navy-100">
              <Smartphone className="mt-0.5 size-4 shrink-0 text-gold-500" /><div><b>{t('s_mobile')}: </b>{t('s_mobileHint')}</div>
            </div>
          </>}
          {nat && dev && (
            <div className="space-y-2 border-t border-navy-100 pt-3 dark:border-navy-800">
              <div className="text-sm font-semibold">{t('s_deviceOpts')}</div>
              <Toggle label={t('kioskMode')} checked={kiosk} onChange={async (v) => setKiosk(await nat.setKiosk(v))} />
              <Toggle label={t('s_kioskStart')} checked={!!dev.kioskOnStart} onChange={async (v) => setDev({ ...dev, ...(await nat.setDevice({ kioskOnStart: v })) })} />
              <Toggle label={t('s_autoStart')} checked={!!dev.autoStart} onChange={async (v) => setDev({ ...dev, ...(await nat.setDevice({ autoStart: v })) })} />
              {isClient ? (
                <Button variant="outline" icon={Unlink} onClick={() => nat.disconnect()}>{t('s_disconnect')}</Button>
              ) : (
                <div>
                  <div className="mb-1 text-sm font-semibold">{t('s_connect')}</div>
                  <div className="flex gap-2">
                    <Input dir="ltr" placeholder="192.168.1.10" value={url} onChange={(e) => setUrl(e.target.value)} className="max-w-xs" />
                    <Button icon={Link2} loading={busy} disabled={!url} onClick={async () => {
                      setBusy(true);
                      try { const r = await nat.connect(url); if (r && !r.ok) toast(t('err_SERVER_UNREACHABLE'), 'error'); } finally { setBusy(false); }
                    }}>{t('s_connectBtn')}</Button>
                  </div>
                  <p className="mt-1 text-xs text-navy-400">{t('s_connectHint')}</p>
                </div>
              )}
            </div>
          )}
        </div>
        {net && !isClient && net.addresses[0] && (
          <div className="flex flex-wrap justify-center gap-3">
            {net.addresses.slice(0, 2).map((a) => (
              <div key={a.url} className="rounded-2xl border border-navy-100 bg-white p-2 text-center dark:border-navy-800">
                <img src={a.qr} alt={a.url} className="size-36" />
                <div className="mt-1 font-mono text-[11px] text-navy-500" dir="ltr">{a.url}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

function WipeDialog({ open, onClose, onDone }) {
  const { t, call, toast, refreshPublic } = useApp();
  const [pw, setPw] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setPw(''); setWord(''); } }, [open]);
  const ok = pw && word.trim() === t('s_wipeWord');
  return (
    <Modal open={open} onClose={onClose} size="sm" icon={AlertTriangle} title={t('s_wipe')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        <Button variant="danger" icon={Trash2} loading={busy} disabled={!ok} onClick={async () => {
          setBusy(true);
          try { await call('system:wipe', pw); toast(t('s_wipeDone')); await refreshPublic(); onClose(); onDone(); } catch (_) { /* shown */ } finally { setBusy(false); }
        }}>{t('s_wipe')}</Button></>}>
      <div className="mb-4 rounded-xl bg-bad-500/10 p-3 text-sm text-bad-600 dark:text-bad-400">{t('s_wipeHint')}</div>
      <div className="space-y-3">
        <Field label={t('b_yourPassword')} required><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Field label={t('s_wipeConfirm')} required><Input value={word} onChange={(e) => setWord(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

const SESSION_HOURS = [1, 2, 4, 8, 12, 24, 72, 168, 336, 720, 0];
const IDLE_MIN = [0, 15, 30, 60, 120, 240];

/** Admin login duration & inactivity logout; saved as soon as they change. */
function SessionControls({ s, setS }) {
  const { t, call, toast } = useApp();
  const hoursLabel = (h) => {
    if (!h) return t('dur_never');
    if (h === 720) return t('dur_month');
    if (h === 336) return t('dur_weeks');
    if (h === 168) return t('dur_week');
    if (h === 24) return t('dur_day');
    if (h % 24 === 0) return t('dur_days', { n: h / 24 });
    if (h === 1) return t('dur_hour');
    if (h === 2) return t('dur_2h');
    return t(h <= 10 ? 'dur_hours' : 'dur_hours11', { n: h });
  };
  const minLabel = (m) => (!m ? t('dur_off') : m % 60 === 0 ? hoursLabel(m / 60) : t('dur_min', { n: m }));
  const change = async (k, v) => {
    setS((x) => ({ ...x, [k]: v }));
    await call('settings:set', { [k]: v });
    toast(t('saved'));
  };
  const opts = (list, cur) => (list.includes(cur) ? list : [...list, cur]);
  const hrs = Number(s.adminSessionHours) || 0;
  const idle = Number(s.adminIdleMin) || 0;
  return (
    <div id="session-controls" className="mt-4 grid gap-3 rounded-xl border border-navy-100 p-3 md:grid-cols-2 dark:border-navy-800">
      <Field label={t('s_session')} hint={t('s_sessionHint')}>
        <Select value={hrs} onChange={(e) => change('adminSessionHours', Number(e.target.value))}>
          {opts(SESSION_HOURS, hrs).map((h) => <option key={h} value={h}>{hoursLabel(h)}</option>)}
        </Select>
      </Field>
      <Field label={t('s_idleSel')}>
        <Select value={idle} onChange={(e) => change('adminIdleMin', Number(e.target.value))}>
          {opts(IDLE_MIN, idle).map((m) => <option key={m} value={m}>{minLabel(m)}</option>)}
        </Select>
      </Field>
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
