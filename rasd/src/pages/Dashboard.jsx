import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, AreaChart, Area, PieChart, Pie, Cell } from 'recharts';
import { LayoutDashboard, Users, UserCheck, LogOut, UserX, Timer, AlertTriangle, Percent, Clock, Hourglass, TrendingUp, Activity, RefreshCw, CalendarDays, LogIn, Flame } from 'lucide-react';
import { useApp, useLive } from '../lib/app';
import { PageHeader, Stat, Spinner, Button, Empty, Badge } from '../components/ui';
import RangePicker from '../components/RangePicker';
import { hours1, durLong, fmtTime12, fmtDate, dur } from '../lib/format';

const COLORS = ['#2f4f7f', '#D6B67C', '#18805B', '#4f6d9c', '#c49a55', '#B83D42', '#7e97bd', '#8a6533'];

export default function Dashboard() {
  const { t, call, lang, theme } = useApp();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [range, setRange] = useState({ preset: 'cycle', from: '', to: '' });
  const load = useCallback(async () => {
    const q = range.preset === 'cycle' ? {} : { from: range.from, to: range.to };
    setD(await call('stats:dashboard', q));
  }, [call, range]);
  useLive(load, [load]);
  useEffect(() => { const i = setInterval(load, 60000); return () => clearInterval(i); }, [load]);

  if (!d) return <Spinner />;
  if (!d.cycle) return <Empty icon={CalendarDays} text={t('noCycle')} />;
  const k = d.kpi;
  const axis = { fontSize: 11, fill: theme === 'dark' ? '#aebfd8' : '#4f6d9c' };
  const grid = theme === 'dark' ? '#1a3152' : '#eef2f8';
  const tip = { contentStyle: { borderRadius: 12, border: 'none', boxShadow: '0 8px 24px rgba(0,0,0,.12)', fontFamily: 'inherit', background: theme === 'dark' ? '#132840' : '#fff' } };
  const dayLabel = (x) => `${t(`wd${x.weekday}`)} ${x.date.slice(8, 10)}/${x.date.slice(5, 7)}`;
  const daily = d.daily.map((x) => ({ ...x, label: dayLabel(x) }));

  return (
    <div className="space-y-6">
      <PageHeader title={t('dash_title')} icon={LayoutDashboard}
        subtitle={`${t('officialHours')}: ${d.officialStart} – ${d.officialEnd}`}
        actions={<><RangePicker value={range} onChange={setRange} cycle={d.cycle} /><Button variant="outline" size="sm" icon={RefreshCw} onClick={load}>{t('refresh')}</Button></>} />

      <div>
        <h2 className="mb-3 text-sm font-bold text-navy-500 dark:text-navy-300">{t('dash_today')}</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
          <Stat tone="navy" label={t('k_total')} value={k.totalTeachers} icon={Users} onClick={() => nav('/admin/teachers')} />
          <Stat tone="gold" label={t('k_rate')} value={`${k.attendanceRate}%`} icon={Percent} sub={`${k.presentToday} / ${k.totalTeachers}`} />
          <Stat label={t('k_present')} value={k.presentToday} icon={UserCheck} accent="text-ok-500" />
          <Stat label={t('k_in')} value={k.inNow} icon={Activity} accent="text-ok-500" onClick={() => nav('/admin/present')} />
          <Stat label={t('k_left')} value={k.leftToday} icon={LogOut} accent="text-navy-500" />
          <Stat label={t('k_absent')} value={k.absentToday} icon={UserX} accent="text-bad-500" onClick={() => nav('/admin/absence')} />
          <Stat label={t('k_late')} value={k.lateToday} icon={Timer} accent="text-gold-600" onClick={() => nav('/admin/late')} />
          <Stat label={t('k_notOut')} value={k.notCheckedOut} icon={AlertTriangle} accent="text-bad-500" sub={k.incomplete ? `${t('k_incomplete')}: ${k.incomplete}` : null} onClick={() => nav('/admin/attendance?status=incomplete')} />
          <Stat label={t('k_todayHours')} value={hours1(k.todayMinutes)} icon={Clock} sub={durLong(k.todayMinutes, lang)} />
          <Stat label={t('k_rangeHours')} value={hours1(k.rangeMinutes)} icon={Hourglass} sub={`${fmtDate(d.from, lang)} – ${fmtDate(d.to, lang)}`} />
          <Stat label={t('k_cycleHours')} value={hours1(k.cycleMinutes)} icon={TrendingUp} />
          <Stat label={t('k_avg')} value={dur(k.avgMinutes)} icon={Timer} sub={`${t('k_rangeRate')}: ${k.rangeAttendanceRate}%`} />
          <Stat label={t('k_overtime')} value={k.overtimeToday} icon={Flame} accent="text-bad-500" sub={t('overtimeHint', { h: dur(d.overtimeAfter) })} onClick={() => document.getElementById('overtime-panel')?.scrollIntoView({ behavior: 'smooth' })} />
          <Stat label={t('k_rangeOvertime')} value={k.rangeOvertimeCases} icon={Flame} accent="text-gold-600" sub={`${t('overtime')}: ${dur(k.rangeOvertimeMinutes)}`} onClick={() => nav('/admin/reports?type=overtime')} />
        </div>
      </div>

      <div id="overtime-panel" className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-bold"><Flame className="size-5 text-bad-500" />{t('overtimeTitle')}</h3>
          <div className="flex items-center gap-2">
            <Badge tone="gold">{t('overtimeHint', { h: dur(d.overtimeAfter) })}</Badge>
            <Button size="sm" variant="outline" onClick={() => nav('/admin/reports?type=overtime')}>{t('viewAll')}</Button>
          </div>
        </div>
        {d.overtimeToday.length ? (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {d.overtimeToday.map((o) => (
              <div key={o.teacher_id} className="flex items-center gap-3 rounded-xl border border-bad-500/20 bg-bad-500/5 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate text-sm font-semibold">{o.isIn && <span className="size-2 animate-pulse rounded-full bg-ok-500" />}{o.name}</div>
                  <div className="text-xs text-navy-400">{t('totalToday')}: {dur(o.total)}</div>
                </div>
                <div className="text-end"><div className="text-lg font-bold tabular-nums text-bad-500">+{dur(o.over)}</div></div>
              </div>
            ))}
          </div>
        ) : <div className="py-6 text-center text-sm text-navy-400">{t('overtimeNone')}</div>}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-bold">{t('chart_daily')}</h3>
            <div className="flex gap-2 text-xs"><Badge tone="red">{t('k_rangeAbsent')}: {k.rangeAbsent}</Badge><Badge tone="gold">{t('k_rangeLate')}: {k.rangeLate}</Badge><Badge>{t('k_workdays')}: {k.workdaysElapsed}/{k.workdays}</Badge></div>
          </div>
          <div className="h-72" dir="ltr">
            {daily.length ? (
              <ResponsiveContainer>
                <BarChart data={daily} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                  <XAxis dataKey="label" tick={axis} reversed={lang !== 'en'} />
                  <YAxis tick={axis} allowDecimals={false} orientation={lang !== 'en' ? 'right' : 'left'} />
                  <Tooltip {...tip} cursor={{ fill: 'rgba(214,182,124,.12)' }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="present" name={t('present')} fill={theme === 'dark' ? '#7e97bd' : '#132840'} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="absent" name={t('absent')} fill="#B83D42" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="late" name={t('late')} fill="#D6B67C" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <Empty text={t('noData')} />}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-bold">{t('chart_subject')}</h3>
          <div className="h-72" dir="ltr">
            {d.bySubject.length ? (
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={d.bySubject} dataKey="hours" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={2}>
                    {d.bySubject.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip {...tip} formatter={(v) => `${v} ${t('hours')}`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : <Empty text={t('noData')} />}
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <h3 className="mb-4 font-bold">{t('chart_hours')}</h3>
          <div className="h-64" dir="ltr">
            {daily.length ? (
              <ResponsiveContainer>
                <AreaChart data={daily}>
                  <defs>
                    <linearGradient id="gh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#D6B67C" stopOpacity={0.6} /><stop offset="1" stopColor="#D6B67C" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
                  <XAxis dataKey="label" tick={axis} reversed={lang !== 'en'} />
                  <YAxis tick={axis} orientation={lang !== 'en' ? 'right' : 'left'} />
                  <Tooltip {...tip} formatter={(v) => `${v} ${t('hours')}`} />
                  <Area type="monotone" dataKey="hours" name={t('chart_hours')} stroke="#c49a55" strokeWidth={2.5} fill="url(#gh)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : <Empty text={t('noData')} />}
          </div>
          {d.arrivals.length > 0 && (
            <>
              <h3 className="mb-2 mt-4 text-sm font-bold">{t('chart_arrivals')}</h3>
              <div className="h-32" dir="ltr">
                <ResponsiveContainer>
                  <BarChart data={d.arrivals}>
                    <XAxis dataKey="hour" tick={axis} reversed={lang !== 'en'} />
                    <Tooltip {...tip} />
                    <Bar dataKey="count" name={t('present')} fill="#18805B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
        <div className="card flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">{t('recent')}</h3>
            <button onClick={() => nav('/admin/attendance')} className="text-xs font-semibold text-gold-600 hover:underline">{t('viewAll')}</button>
          </div>
          <div className="-mx-2 flex-1 space-y-1 overflow-y-auto">
            {d.recent.length ? d.recent.map((e, i) => (
              <div key={`${e.id}-${e.type}-${i}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-navy-50 dark:hover:bg-navy-800/60">
                <div className={`flex size-9 items-center justify-center rounded-xl ${e.type === 'in' ? 'bg-ok-500/10 text-ok-500' : 'bg-bad-500/10 text-bad-500'}`}>
                  {e.type === 'in' ? <LogIn className="size-4 rtl:rotate-180" /> : <LogOut className="size-4 rtl:rotate-180" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{e.name}</div>
                  <div className="text-xs text-navy-400">{t(e.type === 'in' ? 'ev_in' : 'ev_out')}{e.minutes != null ? ` • ${dur(e.minutes)}` : ''}{e.source !== 'kiosk' ? ` • ${t(`src_${e.source}`)}` : ''}</div>
                </div>
                <div className="text-end text-xs tabular-nums text-navy-500 dark:text-navy-300">
                  <div className="font-semibold">{fmtTime12(e.time, lang)}</div>
                  <div className="text-[10px] text-navy-300">{fmtDate(e.time, lang)}</div>
                </div>
              </div>
            )) : <Empty text={t('noData')} />}
          </div>
        </div>
      </div>
    </div>
  );
}
