import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { useApp } from '../lib/app';
import { Field, Input } from './ui';

/** Choose any set of subjects. value: null = all subjects, otherwise the chosen list. */
export default function SubjectPicker({ value, list, onChange }) {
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
          <div className="absolute left-1/2 top-full z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border border-navy-100 bg-white p-2 shadow-xl dark:border-navy-700 dark:bg-navy-900">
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
