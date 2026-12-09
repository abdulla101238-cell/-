import { useApp } from '../lib/app';
import { todayStr, startOfWeek } from '../lib/format';
import { Segmented } from './ui';

/** value: { preset: 'cycle'|'week'|'today'|'custom', from, to } */
export default function RangePicker({ value, onChange, cycle }) {
  const { t } = useApp();
  const set = (preset) => {
    const today = todayStr();
    if (preset === 'today') onChange({ preset, from: today, to: today });
    else if (preset === 'week') onChange({ preset, from: startOfWeek(today), to: today });
    else if (preset === 'cycle') onChange({ preset, from: cycle ? cycle.start_date : '', to: cycle ? cycle.end_date : '' });
    else onChange({ ...value, preset });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented value={value.preset} onChange={set} options={[
        { value: 'today', label: t('todayLbl') }, { value: 'week', label: t('thisWeek') },
        { value: 'cycle', label: t('wholeCycle') }, { value: 'custom', label: t('dateRange') },
      ]} />
      {value.preset === 'custom' && (
        <div className="flex items-center gap-1.5 animate-fade">
          <input type="date" className="input h-8 w-36 text-xs" value={value.from || ''} onChange={(e) => onChange({ ...value, from: e.target.value })} />
          <span className="text-xs text-navy-400">{t('to')}</span>
          <input type="date" className="input h-8 w-36 text-xs" value={value.to || ''} onChange={(e) => onChange({ ...value, to: e.target.value })} />
        </div>
      )}
    </div>
  );
}
