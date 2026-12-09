'use strict';
const path = require('path');
const { pathToFileURL } = require('url');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** fontBase: URL prefix of the font folder (file:// for PDF rendering, http path for browser printing). */
function fontFaces(fontBase) {
  const base = fontBase || `${pathToFileURL(path.join(__dirname, '..', 'assets', 'fonts')).href}/`;
  const f = (sub, w) => `${base}ibm-plex-sans-arabic-${sub}-${w}-normal.woff2`;
  return [400, 700].map((w) => `
    @font-face{font-family:'Plex';font-weight:${w};src:url('${f('arabic', w)}') format('woff2');unicode-range:U+0600-06FF,U+0750-077F,U+FB50-FDFF,U+FE70-FEFF;}
    @font-face{font-family:'Plex';font-weight:${w};src:url('${f('latin', w)}') format('woff2');}`).join('');
}

/** Build a printable HTML document for a report. */
function reportHtml(report, { fontBase } = {}) {
  const rtl = report.rtl !== false;
  const logo = (src) => (src ? `<img class="logo" src="${esc(src)}">` : '<div class="logo"></div>');
  const head = report.columns.map((c) => `<th>${esc(c.label)}</th>`).join('');
  const body = report.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
  const foot = report.footerRow ? `<tfoot><tr>${report.footerRow.map((v) => `<td>${esc(v)}</td>`).join('')}</tr></tfoot>` : '';
  const meta = (report.meta || []).map(([k, v]) => `<span><b>${esc(k)}:</b> ${esc(v)}</span>`).join('');
  const summary = (report.summary || []).map(([k, v]) => `<div class="kpi"><div class="v">${esc(v)}</div><div class="k">${esc(k)}</div></div>`).join('');
  const p = report.principal;
  const principal = p && p.name ? `<div class="principal"><div class="pn">${esc(p.name)}</div><div class="pt">${esc(p.title || '')}</div><div class="line"></div><div class="sl">${esc(p.signLabel || '')}</div></div>` : '';
  const header = report.header
    ? `<header class="lh"><img src="${esc(report.header)}"></header>`
    : `<header>${logo(report.logoStart)}<div class="org"><div class="l1">${esc(report.org1 || '')}</div><div class="l2">${esc(report.org2 || '')}</div><div class="l3">${esc(report.org3 || '')}</div></div>${logo(report.logoEnd)}</header>`;
  return `<!DOCTYPE html><html lang="${rtl ? 'ar' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<style>
${fontFaces(fontBase)}
@page { size: A4 ${report.landscape ? 'landscape' : 'portrait'}; margin: 12mm 10mm 16mm; }
*{box-sizing:border-box}
body{font-family:'Plex',Tahoma,Arial,sans-serif;color:#1b2333;margin:0;font-size:${report.columns.length > 9 ? 9.5 : 11}px}
header{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #D6B67C;padding-bottom:8px;margin-bottom:10px}
.logo{width:64px;height:64px;object-fit:contain}
.org{text-align:center;flex:1}
.org .l1{font-size:13px;font-weight:700;color:#132840}
.org .l2{font-size:12px;color:#132840}
.org .l3{font-size:11px;color:#6b7280}
h1{font-size:18px;color:#132840;text-align:center;margin:6px 0 2px}
.sub{text-align:center;color:#4b5563;margin-bottom:6px}
.meta{display:flex;flex-wrap:wrap;gap:6px 18px;justify-content:center;color:#374151;margin-bottom:10px;font-size:10.5px}
.kpis{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 12px}
.kpi{flex:1;min-width:90px;border:1px solid #e5dcc7;border-radius:8px;padding:6px;text-align:center;background:#fbf8f1}
.kpi .v{font-size:15px;font-weight:700;color:#132840}.kpi .k{font-size:9.5px;color:#6b7280}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
th{background:#132840;color:#fff;font-weight:700;padding:6px 4px;border-bottom:2px solid #D6B67C;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td{padding:5px 4px;text-align:center;border-bottom:1px solid #e5e7eb}
tbody tr:nth-child(even) td{background:#f8f5ee;-webkit-print-color-adjust:exact;print-color-adjust:exact}
tfoot td{font-weight:700;background:#efe6d2;-webkit-print-color-adjust:exact;print-color-adjust:exact}
tr{page-break-inside:avoid}
.empty{text-align:center;color:#6b7280;padding:30px}
header.lh{display:block;border:none;padding:0;margin-bottom:8px}
header.lh img{width:100%;display:block}
.principal{width:260px;margin-top:40px;margin-inline-start:auto;text-align:center;page-break-inside:avoid}
.principal .pn{font-size:13px;font-weight:700;color:#132840}
.principal .pt{font-size:12px;color:#374151;margin-top:2px}
.principal .line{border-bottom:1.5px solid #374151;height:46px;margin:0 20px}
.principal .sl{font-size:10px;color:#6b7280;margin-top:3px}
@media print{body{margin:0}}
</style></head><body>
${header}
<h1>${esc(report.title)}</h1>
${report.subtitle ? `<div class="sub">${esc(report.subtitle)}</div>` : ''}
<div class="meta">${meta}</div>
${summary ? `<div class="kpis">${summary}</div>` : ''}
${report.rows.length ? `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table>` : `<div class="empty">${esc(report.emptyText || '—')}</div>`}
${principal}
</body></html>`;
}

function footerTemplate(text, rtl) {
  return `<div style="font-size:8px;width:100%;padding:0 10mm;color:#6b7280;display:flex;justify-content:space-between;direction:${rtl ? 'rtl' : 'ltr'};font-family:Tahoma,Arial">
  <span>${esc(text)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
}

module.exports = { reportHtml, footerTemplate };
