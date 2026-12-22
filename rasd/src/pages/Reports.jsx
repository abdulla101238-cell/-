import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, CalendarDays, Users, UserRound, Sigma, UserX, UserCheck, AlertTriangle, BookOpen, School, Flame, Award, SlidersHorizontal, Play, ClipboardList, ChevronDown, Check } from 'lucide-react';
import { useApp } from '../lib/app';
import { useSearchParams } from 'react-router-dom';
import DataTable from '../components/DataTable';
import { PageHeader, Button, Field, Input, Select, Badge, Spinner, Segmented } from '../components/ui';
import { todayStr, fmtDate, hm, dur, durLong, hours1 } from '../lib/format';

const TYPES = [
  { id: 'daily', icon: CalendarDays }, { id: 'overtime', icon: Flame }, { id: 'all', icon: Users }, { id: 'teacher', icon: UserRound },
  { id: 'totals', icon: Sigma }, { id: 'absence', icon: UserX }, { id: 'present', icon: UserCheck },
  { id: 'notout', icon: AlertTriangle }, { id: 'records', icon: ClipboardList }, { id: 'bySubject', icon: BookOpen }, { id: 'bySchool', icon: School },
  { id: 'final', icon: Award }, { id: 'custom', icon: SlidersHorizontal },
];

const statusTone = { present: 'green', absent: 'red', in: 'blue', incomplete: 'gold' };

export default function Reports() {
  const { t, call, lang } = useApp();
  const [sp] = useSearchParams();
  const [type, setType] = useState(() => (TYPES.some((x) => x.id === sp.get('type')) ? sp.get('type') : 'daily'));
  const [cycle, setCycle] = useState(null);
  const [opts, setOpts] = useState({ schools: [], subjects: [], teachers: [] });
  const [f, setF] = useState({ cycleId: '', date: todayStr(), from: '', to: '', teacherId: '', school: '', subjects: null, absType: 'all', base: 'daily', sortKey: '', sortDir: 'asc' });
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [runKey, setRunKey] = useState(0);

  useEffect(() => {
    (async () => {
      const cur = await call('work:get');
      setCycle(cur);
      if (cur) setF((x) => ({ ...x, cycleId: String(cur.id), from: cur.start_date, to: todayStr() < cur.end_date ? (todayStr() < cur.start_date ? cur.end_date : todayStr()) : cur.end_date }));
    })();
  }, [call]);
  useEffect(() => { if (f.cycleId) call('stats:filterOptions', Number(f.cycleId)).then(setOpts); }, [f.cycleId, call]);

  const run = useCallback(async () => {
    if (!f.cycleId) return;
    if (type === 'teacher' && !f.teacherId) { setData({ rows: [], needTeacher: true }); return; }
    setBusy(true);
    const subjOk = (r) => !f.subjects || f.subjects.includes(r.subject || '');
    try {
      const filters = { school: f.school || undefined, subject: f.subjects ? (f.subjects.length ? f.subjects : ['\u0000']) : undefined, teacherId: type === 'teacher' ? Number(f.teacherId) : (f.teacherId ? Number(f.teacherId) : undefined) };
      const q = { cycleId: Number(f.cycleId), from: f.from, to: f.to, filters };
      let res;
      const base = type === 'custom' ? f.base : null;
      if (type === 'daily') res = await call('stats:daily', { ...q, from: f.date, to: f.date });
      else if (['all', 'teacher', 'absence', 'overtime'].includes(type) || base === 'daily') res = await call('stats:daily', q);
      else if (['totals', 'final'].includes(type) || base === 'totals') res = await call('stats:totals', q);
      else if (type === 'present') res = { rows: (await call('attendance:presentNow')).filter(subjOk) };
      else if (type === 'notout') {
        const rows = await call('attendance:list', { cycleId: Number(f.cycleId) });
        res = { rows: rows.filter((r) => r.status !== 'closed' && subjOk(r)) };
      } else if (type === 'records' || base === 'records') {
        const rows = await call('attendance:list', { cycleId: Number(f.cycleId), from: f.from, to: f.to });
        res = { rows: rows.filter((r) => (!filters.school || r.school === filters.school) && subjOk(r) && (!filters.teacherId || r.teacher_id === filters.teacherId)) };
      } else if (type.startsWith('by')) res = await call('stats:groups', { bySubject: 'subject', bySchool: 'school' }[type], q);
      let rows = res.rows || [];
      if (type === 'overtime') rows = rows.filter((r) => r.overtime > 0);
      if (type === 'absence') {
        rows = rows.flatMap((r) => {
          const out = [];
          if (r.status === 'absent') out.push({ ...r, kind: 'absent' });
          if (r.late > 0) out.push({ ...r, kind: 'late' });
          if (r.early > 0) out.push({ ...r, kind: 'early' });
          return out;
        }).filter((r) => f.absType === 'all' || r.kind === f.absType);
      }
      setData({ ...res, rows });
      setRunKey((k) => k + 1);
    } finally { setBusy(false); }
  }, [call, f, type]);
  useEffect(() => { setData(null); }, [type]);
  useEffect(() => { if (cycle) run(); /* auto-run on type/cycle change */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, f.cycleId]);

  const C = useMemo(() => colDefs(t, lang), [t, lang]);
  const effective = type === 'custom' ? { daily: 'all', totals: 'totals', records: 'records' }[f.base] : type;
  const columns = useMemo(() => {
    const pick = (...keys) => [C.index, ...keys.map((k) => C[k])];
    switch (effective) {
      case 'daily': return pick('personal_no', 'name', 'subject', 'school', 'first_in', 'last_out', 'worked', 'overtime', 'late', 'late_reason', 'early', 'early_reason', 'dstatus');
      case 'all': return pick('date', 'weekday', 'personal_no', 'name', 'subject', 'school', 'first_in', 'last_out', 'worked', 'overtime', 'late', 'late_reason', 'early', 'early_reason', 'dstatus');
      case 'overtime': return pick('date', 'weekday', 'personal_no', 'name', 'subject', 'school', 'first_in', 'last_out', 'worked', 'overtime');
      case 'teacher': return pick('date', 'weekday', 'first_in', 'last_out', 'worked', 'overtime', 'late', 'late_reason', 'early', 'early_reason', 'dstatus');
      case 'absence': return pick('date', 'weekday', 'personal_no', 'name', 'subject', 'school', 'kind', 'first_in', 'last_out', 'late', 'late_reason', 'early', 'early_reason');
      case 'totals': case 'final': return pick('personal_no', 'name', 'subject', 'school', 'present_days', 'absent_days', 'attendance_rate', 'tworked', 'avg', 'overtime_days', 'tovertime', 'late_days', 'tlate', 'early_days', 'tearly', 'incomplete');
      case 'present': return pick('personal_no', 'name', 'subject', 'school', 'since', 'elapsed');
      case 'notout': return pick('date', 'personal_no', 'name', 'subject', 'check_in', 'rstatus');
      case 'records': return pick('date', 'weekday_r', 'personal_no', 'name', 'subject', 'school', 'check_in', 'check_out', 'minutes', 'rstatus', 'source', 'notes');
      default: return [C.index, C.key, C.teachers, C.present_days, C.absent_days, C.attendance_rate, C.tworked, C.avg, C.late_days, C.tlate, C.incomplete];
    }
  }, [C, effective]);

  const rows = useMemo(() => (data ? data.rows.map((r, i) => ({ ...r, _i: i + 1 })) : []), [data]);
  const typeTitle = t(`r_${type}`);
  const totalWorked = rows.reduce((s, r) => s + (r.worked || 0), 0);
  const meta = [
    [t('r_period'), type === 'daily' ? fmtDate(f.date, lang) : type === 'present' || type === 'notout' ? fmtDate(todayStr(), lang) : `${fmtDate(f.from, lang)} – ${fmtDate(f.to, lang)}`],
  ];
  if (type === 'teacher' && f.teacherId) { const tt = opts.teachers.find((x) => String(x.id) === String(f.teacherId)); if (tt) meta.push([t('teacher'), `${tt.name} (${tt.personal_no})`]); }
  if (f.school) meta.push([t('school'), f.school]);
  if (f.subjects) meta.push([t('subject'), f.subjects.join('، ') || '—']);

  const summary = useMemo(() => {
    if (!data) return null;
    if (['totals', 'final'].includes(effective)) {
      const s = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
      return [[t('k_total'), rows.length], [t('col_present_days'), s('present_days')], [t('col_absent_days'), s('absent_days')], [t('col_worked'), `${hours1(s('worked'))} ${t('hours')}`], [t('col_overtime_days'), s('overtime_days')], [t('col_late_days'), s('late_days')], [t('col_incomplete'), s('incomplete')]];
    }
    if (effective === 'overtime') {
      return [[t('col_overtime_days'), rows.length], [t('col_teachers'), new Set(rows.map((r) => r.teacher_id)).size], [t('col_overtime'), durLong(rows.reduce((a, r) => a + (r.overtime || 0), 0), lang)]];
    }
    if (['daily', 'all', 'teacher'].includes(effective)) {
      const present = rows.filter((r) => r.status !== 'absent').length;
      return [[t('present'), present], [t('absent'), rows.filter((r) => r.status === 'absent').length], [t('late'), rows.filter((r) => r.late > 0).length], [t('col_overtime'), rows.filter((r) => r.overtime > 0).length], [t('col_worked'), durLong(totalWorked, lang)]];
    }
    return null;
  }, [data, effective, rows, t, lang, totalWorked]);

  const footerRow = (cols, rs) => {
    const sums = { worked: 'worked', tworked: 'worked', present_days: 'present_days', absent_days: 'absent_days', late_days: 'late_days', early_days: 'early_days', incomplete: 'incomplete', teachers: 'teachers', sessions: 'sessions', minutes: 'minutes', tlate: 'late', tearly: 'early', overtime: 'overtime', tovertime: 'overtime', overtime_days: 'overtime_days' };
    const timeKeys = ['worked', 'tworked', 'minutes', 'tlate', 'tearly', 'overtime', 'tovertime'];
    if (!cols.some((c) => sums[c.key])) return undefined;
    return cols.map((c, i) => {
      if (i === 0) return t('total');
      if (!sums[c.key]) return '';
      const v = rs.reduce((a, r) => a + (Number(r[sums[c.key]]) || 0), 0);
      return timeKeys.includes(c.key) ? dur(v) : v;
    });
  };

  const showRange = !['daily', 'present', 'notout'].includes(type);
  return (
    <div>
      <PageHeader title={t('r_title')} icon={BarChart3} />
      <div className="grid gap-5 xl:grid-cols-[260px_1fr]">
        <div className="card h-fit p-2">
          {TYPES.map((x) => (
            <button key={x.id} onClick={() => setType(x.id)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm transition ${type === x.id ? 'bg-navy-800 font-semibold text-white dark:bg-gold-400 dark:text-navy-950' : 'hover:bg-navy-50 dark:hover:bg-navy-800'}`}>
              <x.icon className={`size-4 ${type === x.id ? 'text-gold-400 dark:text-navy-950' : 'text-navy-400'}`} />{t(`r_${x.id}`)}
            </button>
          ))}
        </div>
        <div className="min-w-0 space-y-4">
          <div className="card p-4">
            <div className="mb-3 flex items-center gap-2 font-bold">{typeTitle}</div>
            <div className="flex flex-wrap items-end gap-3">
              {type === 'daily' && <Field label={t('date')}><Input type="date" className="w-40" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>}
              {showRange && <>
                <Field label={t('from')}><Input type="date" className="w-40" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
                <Field label={t('to')}><Input type="date" className="w-40" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
              </>}
              {(type === 'teacher' || type === 'custom') && (
                <Field label={t('teacher')}>
                  <Select className="w-64" value={f.teacherId} onChange={(e) => setF({ ...f, teacherId: e.target.value })}>
                    <option value="">{type === 'teacher' ? t('selectTeacher') : t('all')}</option>
                    {opts.teachers.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.personal_no}</option>)}
                  </Select>
                </Field>
              )}
              {!['present', 'notout', 'teacher', 'bySubject', 'bySchool'].includes(type) && (
                <FilterSelect label={t('school')} value={f.school} list={opts.schools} onChange={(v) => setF({ ...f, school: v })} />
              )}
              {type !== 'teacher' && (
                <SubjectPicker value={f.subjects} list={opts.subjects} onChange={(v) => setF({ ...f, subjects: v })} />
              )}
              {type === 'absence' && (
                <Field label={t('r_statusFilter')}>
                  <Segmented value={f.absType} onChange={(v) => setF({ ...f, absType: v })} options={[{ value: 'all', label: t('all') }, { value: 'absent', label: t('r_onlyAbsent') }, { value: 'late', label: t('r_onlyLate') }, { value: 'early', label: t('r_onlyEarly') }]} />
                </Field>
              )}
              {type === 'custom' && <>
                <Field label={t('r_base')}>
                  <Select className="w-48" value={f.base} onChange={(e) => setF({ ...f, base: e.target.value, sortKey: '' })}>
                    <option value="daily">{t('r_base_daily')}</option><option value="totals">{t('r_base_totals')}</option><option value="records">{t('r_base_records')}</option>
                  </Select>
                </Field>
                <Field label={t('r_sortBy')}>
                  <div className="flex gap-1">
                    <Select className="w-40" value={f.sortKey} onChange={(e) => setF({ ...f, sortKey: e.target.value })}>
                      <option value="">—</option>
                      {columns.filter((c) => c.key !== 'index').map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </Select>
                    <Select className="w-28" value={f.sortDir} onChange={(e) => setF({ ...f, sortDir: e.target.value })}>
                      <option value="asc">{t('r_asc')}</option><option value="desc">{t('r_desc')}</option>
                    </Select>
                  </div>
                </Field>
              </>}
              <Button icon={Play} loading={busy} onClick={run}>{t('r_generate')}</Button>
            </div>
            {type === 'custom' && <p className="mt-3 text-xs text-navy-400">{t('columns')}: ↙ {lang === 'en' ? 'use the Columns button in the table to choose which columns to show and export.' : 'استخدم زر "الأعمدة" في الجدول لاختيار الأعمدة المطلوب عرضها وتصديرها.'}</p>}
          </div>

          {summary && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
              {summary.map(([k, v]) => <div key={k} className="card p-3 text-center"><div className="text-lg font-bold tabular-nums">{v}</div><div className="text-xs text-navy-400">{k}</div></div>)}
            </div>
          )}

          {busy && !data ? <Spinner /> : data && (data.needTeacher ? <div className="card p-10 text-center text-navy-400">{t('r_chooseTeacher')}</div> : (
            <DataTable key={`${type}-${f.base}-${runKey}`} id={`report-${type}${type === 'custom' ? `-${f.base}` : ''}`} columns={columns} rows={rows} rowKey={(r) => r._i}
              initialSort={type === 'custom' && f.sortKey ? { key: f.sortKey, dir: f.sortDir } : undefined}
              exportInfo={{
                title: typeTitle, fileName: `Control-AlHidd-${type}-${todayStr()}`, meta, summary: summary || undefined, footerRow,
              }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function SubjectPicker({ value, list, onChange }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef();
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);
  // value: null = all subjects, otherwise the chosen list
  const chosen = value || list;
  const label = !value ? t('r_allSubjects') : !value.length ? t('r_noSubjects') : value.length <= 2 ? value.join('، ') : t('r_nSubjects', { n: value.length });
  const shown = list.filter((x) => !q || x.includes(q));
  const toggle = (x) => {
    const next = chosen.includes(x) ? chosen.filter((y) => y !== x) : [...chosen, x];
    onChange(next.length === list.length ? null : next);
  };
  return (
    <Field label={t('subject')}>
      <div className="relative" ref={ref}>
        <button type="button" onClick={() => setOpen((o) => !o)} className="input flex w-56 items-center justify-between gap-2 text-start">
          <span className="truncate">{label}</span><ChevronDown className="size-4 shrink-0 text-navy-400" />
        </button>
        {open && (
          <div className="absolute start-0 top-full z-30 mt-1 w-72 rounded-2xl border border-navy-100 bg-white p-2 shadow-xl dark:border-navy-700 dark:bg-navy-900">
            {list.length > 8 && <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} className="mb-2 h-9 text-sm" />}
            <div className="mb-1 flex gap-1 border-b border-navy-100 pb-2 dark:border-navy-800">
              <button type="button" className="flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-navy-700 hover:bg-navy-50 dark:text-navy-100 dark:hover:bg-navy-800" onClick={() => onChange(null)}>{t('r_selectAll')}</button>
              <button type="button" className="flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-navy-500 hover:bg-navy-50 dark:text-navy-300 dark:hover:bg-navy-800" onClick={() => onChange([])}>{t('r_clearAll')}</button>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {shown.map((x) => {
                const on = chosen.includes(x);
                return (
                  <button type="button" key={x} onClick={() => toggle(x)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-navy-50 dark:hover:bg-navy-800">
                    <span className={`flex size-4 shrink-0 items-center justify-center rounded border ${on ? 'border-gold-500 bg-gold-400 text-navy-950' : 'border-navy-300 dark:border-navy-600'}`}>{on && <Check className="size-3" />}</span>
                    <span className="truncate">{x}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Field>
  );
}

function FilterSelect({ label, value, list, onChange }) {
  const { t } = useApp();
  return (
    <Field label={label}>
      <Select className="w-44" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('all')}</option>
        {list.map((x) => <option key={x} value={x}>{x}</option>)}
      </Select>
    </Field>
  );
}

function colDefs(t, lang) {
  const otCell = (v) => (v ? <span className="font-bold text-gold-600 dark:text-gold-300">+{dur(v)}</span> : '—');
  const minCell = (v) => (v ? <span className="font-semibold text-bad-500">{dur(v)}</span> : '—');
  const timeCol = (key, labelKey, field) => ({ key, label: t(labelKey), value: (r) => (r[field] ? r[field].slice(11, 16) : null), render: (r) => <span className="tabular-nums">{hm(r[field])}</span> });
  return {
    index: { key: 'index', label: t('col_index'), value: (r) => r._i, render: (r) => <span className="text-xs text-navy-400">{r._i}</span> },
    date: { key: 'date', label: t('col_date'), value: (r) => r.date, exportValue: (r) => fmtDate(r.date, lang), render: (r) => <span className="tabular-nums">{fmtDate(r.date, lang)}</span> },
    weekday: { key: 'weekday', label: t('col_weekday'), value: (r) => t(`wd${r.weekday}`) },
    weekday_r: { key: 'weekday_r', label: t('col_weekday'), value: (r) => t(`wd${new Date(r.date).getDay()}`), defaultHidden: true },
    personal_no: { key: 'personal_no', label: t('col_personal_no'), type: 'text-id', render: (r) => <span className="font-mono tabular-nums">{r.personal_no}</span> },
    name: { key: 'name', label: t('col_name'), align: 'start', render: (r) => <span className="font-semibold">{r.name}</span> },
    school: { key: 'school', label: t('col_school') },
    subject: { key: 'subject', label: t('col_subject') },
    first_in: timeCol('first_in', 'col_first_in', 'first_in'),
    last_out: timeCol('last_out', 'col_last_out', 'last_out'),
    check_in: timeCol('check_in', 'col_check_in', 'check_in'),
    check_out: timeCol('check_out', 'col_check_out', 'check_out'),
    worked: { key: 'worked', label: t('col_worked'), value: (r) => r.worked, exportValue: (r) => dur(r.worked), render: (r) => <span className="font-semibold tabular-nums">{r.status === 'absent' ? '—' : dur(r.worked)}</span> },
    tworked: { key: 'tworked', label: t('col_worked'), value: (r) => r.worked, exportValue: (r) => dur(r.worked), render: (r) => <span className="font-bold tabular-nums">{dur(r.worked)}</span> },
    minutes: { key: 'minutes', label: t('col_minutes'), value: (r) => r.minutes, exportValue: (r) => (r.minutes == null ? '' : dur(r.minutes)), render: (r) => (r.minutes == null ? '—' : dur(r.minutes)) },
    early_reason: { key: 'early_reason', label: t('col_early_reason'), value: (r) => ((r.kind == null || r.kind === 'early') && r.early_reason ? [r.early_reason, r.early_notes].filter(Boolean).join(' — ') : ''), render: (r) => ((r.kind == null || r.kind === 'early') && r.early_reason ? <span className="text-sm">{r.early_reason}{r.early_notes ? <span className="text-navy-400"> — {r.early_notes}</span> : null}</span> : '') },
    late_reason: { key: 'late_reason', label: t('col_late_reason'), value: (r) => ((r.late && (r.kind == null || r.kind === 'late')) ? [r.late_reason, r.late_notes].filter(Boolean).join(' — ') : ''), render: (r) => ((r.late && (r.kind == null || r.kind === 'late')) ? (r.late_reason ? <span className="text-sm">{r.late_reason}{r.late_notes ? <span className="text-navy-400"> — {r.late_notes}</span> : null}</span> : <span className="text-xs text-bad-500">—</span>) : '') },
    late: { key: 'late', label: t('col_late'), value: (r) => r.late, exportValue: (r) => (r.late ? dur(r.late) : ''), render: (r) => minCell(r.late) },
    early: { key: 'early', label: t('col_early'), value: (r) => r.early, exportValue: (r) => (r.early ? dur(r.early) : ''), render: (r) => minCell(r.early) },
    overtime: { key: 'overtime', label: t('col_overtime'), value: (r) => r.overtime || 0, exportValue: (r) => (r.overtime ? dur(r.overtime) : ''), render: (r) => otCell(r.overtime) },
    tovertime: { key: 'tovertime', label: t('col_overtime'), value: (r) => r.overtime || 0, exportValue: (r) => (r.overtime ? dur(r.overtime) : ''), render: (r) => otCell(r.overtime) },
    overtime_days: { key: 'overtime_days', label: t('col_overtime_days'), type: 'number', render: (r) => (r.overtime_days ? <Badge tone="gold">{r.overtime_days}</Badge> : 0) },
    tlate: { key: 'tlate', label: t('col_late'), value: (r) => r.late, exportValue: (r) => (r.late ? dur(r.late) : ''), render: (r) => minCell(r.late) },
    tearly: { key: 'tearly', label: t('col_early'), value: (r) => r.early, exportValue: (r) => (r.early ? dur(r.early) : ''), render: (r) => minCell(r.early) },
    dstatus: { key: 'dstatus', label: t('col_status'), value: (r) => t(`ds_${r.status}`), render: (r) => <Badge tone={statusTone[r.status]}>{t(`ds_${r.status}`)}</Badge> },
    rstatus: { key: 'rstatus', label: t('col_status'), value: (r) => t(`s_${r.status}`), render: (r) => <Badge tone={{ open: 'green', closed: 'navy', incomplete: 'red' }[r.status]}>{t(`s_${r.status}`)}</Badge> },
    source: { key: 'source', label: t('col_source'), value: (r) => t(`src_${r.source}`) },
    notes: { key: 'notes', label: t('col_notes'), defaultHidden: true },
    kind: { key: 'kind', label: t('col_status'), value: (r) => t({ absent: 'ds_absent', late: 'col_late', early: 'col_early' }[r.kind]), render: (r) => <Badge tone={r.kind === 'absent' ? 'red' : 'gold'}>{t({ absent: 'ds_absent', late: 'col_late', early: 'col_early' }[r.kind])}</Badge> },
    present_days: { key: 'present_days', label: t('col_present_days'), type: 'number' },
    absent_days: { key: 'absent_days', label: t('col_absent_days'), type: 'number', render: (r) => (r.absent_days ? <span className="font-semibold text-bad-500">{r.absent_days}</span> : 0) },
    attendance_rate: { key: 'attendance_rate', label: t('col_attendance_rate'), value: (r) => r.attendance_rate, exportValue: (r) => (r.attendance_rate == null ? '' : `${r.attendance_rate}%`), render: (r) => (r.attendance_rate == null ? '—' : `${r.attendance_rate}%`) },
    avg: { key: 'avg', label: t('col_avg'), value: (r) => r.avg, exportValue: (r) => dur(r.avg), render: (r) => dur(r.avg) },
    late_days: { key: 'late_days', label: t('col_late_days'), type: 'number' },
    early_days: { key: 'early_days', label: t('col_early_days'), type: 'number' },
    incomplete: { key: 'incomplete', label: t('col_incomplete'), type: 'number', render: (r) => (r.incomplete ? <Badge tone="gold">{r.incomplete}</Badge> : 0) },
    since: { key: 'since', label: t('col_since'), value: (r) => hm(r.check_in) },
    elapsed: { key: 'elapsed', label: t('col_elapsed'), value: (r) => r.minutes, exportValue: (r) => dur(r.minutes), render: (r) => dur(r.minutes) },
    key: { key: 'key', label: t('col_key'), align: 'start', render: (r) => <span className="font-semibold">{r.key}</span> },
    teachers: { key: 'teachers', label: t('col_teachers'), type: 'number' },
  };
}
