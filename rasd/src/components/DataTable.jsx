import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, ArrowDown, ArrowUp, Columns3, FileSpreadsheet, FileText, Printer, Search, Check } from 'lucide-react';
import { useApp } from '../lib/app';
import { Button, Empty } from './ui';
import { printHtml, native } from '../lib/api';

/**
 * columns: [{ key, label, render?(row), value?(row) -> sortable/exportable primitive, align?, defaultHidden?, type?: 'number'|'text-id' }]
 * exportInfo: { title, subtitle, meta: [[k,v]], fileName, summary: [[k,v]], signatures: [], footerRow?: fn(visibleCols, rows) }
 */
export default function DataTable({
  id, columns, rows, rowKey = (r, i) => r.id ?? i, exportInfo, toolbar, selectable, selected, onSelect,
  initialSort, pageSize = 150, onRowClick, dense, emptyText, searchable = true,
}) {
  const { t, call, lang, toast } = useApp();
  const storageKey = `rasd.cols.${id}`;
  const [hidden, setHidden] = useState(() => {
    try { const s = localStorage.getItem(storageKey); if (s) return new Set(JSON.parse(s)); } catch (_) { /* ignore */ }
    return new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key));
  });
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(initialSort || null);
  const [limit, setLimit] = useState(pageSize);
  const [colsOpen, setColsOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const colsRef = useRef(null);

  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify([...hidden])); } catch (_) { /* ignore */ } }, [hidden, storageKey]);
  useEffect(() => {
    const h = (e) => { if (colsRef.current && !colsRef.current.contains(e.target)) setColsOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  useEffect(() => setLimit(pageSize), [rows, q, pageSize]);

  const visible = columns.filter((c) => !hidden.has(c.key));
  const valueOf = (c, r) => (c.value ? c.value(r) : r[c.key]);
  const textOf = (c, r) => { const v = c.exportValue ? c.exportValue(r) : valueOf(c, r); return v == null ? '' : String(v); };

  const filtered = useMemo(() => {
    let out = rows || [];
    if (q.trim()) {
      const qq = q.trim().toLowerCase();
      out = out.filter((r) => columns.some((c) => textOf(c, r).toLowerCase().includes(qq)));
    }
    if (sort) {
      const c = columns.find((x) => x.key === sort.key);
      if (c) {
        out = [...out].sort((a, b) => {
          const va = valueOf(c, a); const vb = valueOf(c, b);
          if (va == null && vb == null) return 0;
          if (va == null) return 1;
          if (vb == null) return -1;
          const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), lang === 'en' ? 'en' : 'ar', { numeric: true });
          return sort.dir === 'asc' ? r : -r;
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, sort, columns, lang]);

  const toggleSort = (key) => setSort((s) => (s && s.key === key ? (s.dir === 'asc' ? { key, dir: 'desc' } : null) : { key, dir: 'asc' }));

  const buildReport = () => {
    const cols = visible.filter((c) => !c.noExport);
    const info = exportInfo || {};
    return {
      title: info.title || '',
      subtitle: info.subtitle,
      meta: [...(info.meta || []), [t('r_generated'), new Date().toLocaleString(lang === 'en' ? 'en-GB' : 'ar-BH-u-nu-latn')]],
      summary: info.summary,
      signatures: info.signatures,
      fileName: info.fileName,
      sheetName: info.sheetName || info.title,
      rtl: lang !== 'en',
      emptyText: t('noData'),
      columns: cols.map((c) => ({ label: c.label, type: c.type })),
      rows: filtered.map((r) => cols.map((c) => textOf(c, r))),
      footerRow: info.footerRow ? info.footerRow(cols, filtered) : undefined,
    };
  };
  const doExport = async (kind) => {
    setBusy(kind);
    try {
      if (kind === 'print' || (kind === 'pdf' && !native())) {
        // In the browser a PDF is saved from the print window ("Save as PDF"), with the same layout.
        if (kind === 'pdf') toast(t('pdf_hint'), 'info');
        const r = await call('export:printHtml', buildReport());
        if (r && r.html) printHtml(r.html);
      } else {
        const res = await call(`export:${kind}`, buildReport());
        if (res) toast(t('done'));
      }
    } catch (_) { /* toast shown */ } finally { setBusy(''); }
  };

  const allSelected = selectable && filtered.length > 0 && filtered.every((r) => selected.has(rowKey(r)));

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-navy-100 p-3 dark:border-navy-800">
        {searchable && (
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-navy-300" />
            <input className="input ps-9" placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
        {toolbar}
        <div className="ms-auto flex items-center gap-1.5">
          <span className="px-2 text-xs text-navy-400">{filtered.length} {t('rows')}</span>
          <div className="relative" ref={colsRef}>
            <Button variant="outline" size="sm" icon={Columns3} onClick={() => setColsOpen((x) => !x)}>{t('columns')}</Button>
            {colsOpen && (
              <div className="card absolute end-0 top-10 z-30 max-h-80 w-56 overflow-y-auto p-1.5 animate-fade">
                {columns.map((c) => (
                  <button key={c.key} type="button" onClick={() => setHidden((h) => { const n = new Set(h); n.has(c.key) ? n.delete(c.key) : n.add(c.key); return n; })}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-navy-50 dark:hover:bg-navy-800">
                    <span className={`flex size-4 items-center justify-center rounded border ${hidden.has(c.key) ? 'border-navy-300' : 'border-ok-500 bg-ok-500 text-white'}`}>
                      {!hidden.has(c.key) && <Check className="size-3" />}
                    </span>
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {exportInfo && <>
            <Button variant="outline" size="sm" icon={FileSpreadsheet} loading={busy === 'excel'} onClick={() => doExport('excel')} className="!text-emerald-700 dark:!text-emerald-300">{t('exportExcel')}</Button>
            <Button variant="outline" size="sm" icon={FileText} loading={busy === 'pdf'} onClick={() => doExport('pdf')} className="!text-bad-500">{t('exportPdf')}</Button>
            <Button variant="outline" size="sm" icon={Printer} loading={busy === 'print'} onClick={() => doExport('print')}>{t('print')}</Button>
          </>}
        </div>
      </div>
      <div className="max-h-[calc(100vh-260px)] overflow-auto">
        <table className={`w-full text-sm ${dense ? '' : ''}`}>
          <thead className="sticky top-0 z-10 bg-navy-50/95 backdrop-blur dark:bg-navy-950/95">
            <tr>
              {selectable && (
                <th className="w-10 px-3 py-3">
                  <input type="checkbox" className="size-4 accent-navy-800" checked={allSelected}
                    onChange={() => onSelect(allSelected ? new Set() : new Set(filtered.map(rowKey)))} />
                </th>
              )}
              {visible.map((c) => (
                <th key={c.key} onClick={() => !c.noSort && toggleSort(c.key)}
                  className={`whitespace-nowrap px-3 py-3 text-xs font-bold text-navy-500 dark:text-navy-300 ${c.noSort ? '' : 'cursor-pointer hover:text-navy-900 dark:hover:text-white'} ${c.align === 'start' ? 'text-start' : 'text-center'}`}>
                  <span className="inline-flex items-center gap-1">
                    {c.label}
                    {!c.noSort && (sort && sort.key === c.key ? (sort.dir === 'asc' ? <ArrowUp className="size-3 text-gold-500" /> : <ArrowDown className="size-3 text-gold-500" />) : <ArrowDownUp className="size-3 opacity-25" />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, limit).map((r, i) => {
              const k = rowKey(r, i);
              return (
                <tr key={k} onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={`border-t border-navy-100/70 transition hover:bg-gold-50/60 dark:border-navy-800 dark:hover:bg-navy-800/50 ${onRowClick ? 'cursor-pointer' : ''} ${selectable && selected.has(k) ? 'bg-gold-50 dark:bg-navy-800/60' : ''}`}>
                  {selectable && (
                    <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="size-4 accent-navy-800" checked={selected.has(k)}
                        onChange={() => { const n = new Set(selected); n.has(k) ? n.delete(k) : n.add(k); onSelect(n); }} />
                    </td>
                  )}
                  {visible.map((c) => (
                    <td key={c.key} className={`whitespace-nowrap px-3 ${dense ? 'py-2' : 'py-2.5'} ${c.align === 'start' ? 'text-start' : 'text-center'} ${c.className || ''}`}>
                      {c.render ? c.render(r) : (valueOf(c, r) ?? '—')}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!filtered.length && <Empty text={emptyText || t('noData')} />}
        {filtered.length > limit && (
          <div className="flex justify-center p-3">
            <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + pageSize)}>{t('showing')} {limit} / {filtered.length} — +{pageSize}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
