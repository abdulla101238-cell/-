'use strict';
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');

const NAVY = 'FF132840';
const GOLD = 'FFD6B67C';

const HEADER_ALIASES = {
  personal_no: ['الرقم الشخصي', 'الرقم الشخصى', 'رقم شخصي', 'الرقم', 'رقم الهوية', 'الرقم المدني', 'personal number', 'personal no', 'personal_no', 'cpr', 'id', 'id number', 'national id'],
  name: ['الاسم', 'اسم المعلم', 'اسم المعلمة', 'اسم المعلم/ة', 'الاسم الكامل', 'name', 'full name', 'teacher name', 'teacher'],
  school: ['المدرسة', 'اسم المدرسة', 'school'],
  subject: ['المادة', 'المادة الدراسية', 'التخصص', 'subject'],
  group_name: ['المجموعة', 'مجموعة التصحيح', 'اللجنة', 'group', 'marking group'],
  phone: ['الهاتف', 'رقم الهاتف', 'الجوال', 'رقم الجوال', 'phone', 'mobile'],
};

const norm = (s) => String(s ?? '').replace(/[ً-ْ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[_\-/]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

function cellText(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((t) => t.text).join('');
    if (v.text != null) return String(v.text);
    if (v.result != null) return String(v.result);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return '';
  }
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  return String(v);
}

function detectHeader(rows) {
  const aliasMap = {};
  for (const [field, list] of Object.entries(HEADER_ALIASES)) list.forEach((a) => { aliasMap[norm(a)] = field; });
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const map = {};
    rows[i].forEach((v, idx) => {
      const f = aliasMap[norm(v)];
      if (f && map[f] == null) map[f] = idx;
    });
    if (map.personal_no != null && map.name != null) return { headerIndex: i, map };
  }
  return null;
}

/** Read teachers from an uploaded file (Buffer) – fileName decides the format. */
async function readTeachersBuffer(buffer, fileName) {
  const wb = new ExcelJS.Workbook();
  const ext = path.extname(fileName || '').toLowerCase();
  if (ext === '.csv') await wb.csv.read(Readable.from(buffer.toString('utf8').replace(/^\uFEFF/, '')));
  else if (ext === '.xlsx' || ext === '.xlsm') await wb.xlsx.load(buffer);
  else throw Object.assign(new Error('UNSUPPORTED_FILE'), { code: 'UNSUPPORTED_FILE' });
  const ws = wb.worksheets.find((w) => w.rowCount > 0) || wb.worksheets[0];
  if (!ws) return [];
  const rows = [];
  ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const vals = [];
    for (let c = 1; c <= Math.max(ws.columnCount, 1); c++) vals.push(cellText(row.getCell(c).value).trim());
    rows[rowNumber - 1] = vals;
  });
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
  const header = detectHeader(rows);
  const map = header ? header.map : { personal_no: 0, name: 1, school: 2, subject: 3, group_name: 4, phone: 5 };
  const start = header ? header.headerIndex + 1 : 0;
  const out = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    const get = (f) => (map[f] != null ? r[map[f]] || '' : '');
    if (!r.some((x) => x)) continue;
    out.push({ line: i + 1, personal_no: get('personal_no'), name: get('name'), school: get('school'), subject: get('subject'), group_name: get('group_name'), phone: get('phone') });
  }
  return out;
}

async function readTeachersFile(filePath) { return readTeachersBuffer(fs.readFileSync(filePath), filePath); }

async function templateBuffer(lang = 'ar') {
  const ar = lang !== 'en';
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Al Hidd Control';
  const ws = wb.addWorksheet(ar ? 'المعلمون' : 'Teachers', { views: [{ rightToLeft: ar, state: 'frozen', ySplit: 1 }] });
  const headers = ar
    ? ['الرقم الشخصي', 'الاسم', 'المدرسة', 'المادة', 'الهاتف']
    : ['Personal Number', 'Name', 'School', 'Subject', 'Phone'];
  ws.columns = headers.map((h, i) => ({ header: h, width: [18, 34, 30, 20, 16][i], style: i === 0 || i === 4 ? { numFmt: '@' } : {} }));
  const hr = ws.getRow(1);
  hr.height = 26;
  hr.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = { bottom: { style: 'medium', color: { argb: GOLD } } };
  });
  ws.addRow(ar ? ['850101234', 'مثال: فاطمة أحمد علي', 'مدرسة الحد الثانوية للبنات', 'اللغة العربية', '33334444']
    : ['850101234', 'Example: Fatima Ahmed', 'Al Hidd Secondary Girls School', 'Arabic', '33334444']);
  ws.getRow(2).font = { italic: true, color: { argb: 'FF888888' } };
  const help = wb.addWorksheet(ar ? 'تعليمات' : 'Instructions', { views: [{ rightToLeft: ar }] });
  help.getColumn(1).width = 100;
  const lines = ar ? [
    'تعليمات تعبئة النموذج',
    '١. العمودان (الرقم الشخصي) و(الاسم) إلزاميان، وبقية الأعمدة اختيارية.',
    '٢. احذف صف المثال قبل رفع الملف.',
    '٣. يجب أن يتكون الرقم الشخصي من 9 أرقام فقط، ولا يتكرر.',
    '٤. لا تغيّر عناوين الأعمدة في الصف الأول.',
    '٥. عند وجود رقم شخصي مسجل مسبقاً يمكنك اختيار تجاهله أو تحديث بياناته.',
  ] : [
    'How to fill this template',
    '1. "Personal Number" and "Name" are required; other columns are optional.',
    '2. Delete the example row before uploading.',
    '3. Personal numbers must be exactly 9 digits and unique.',
    '4. Do not change the header titles in the first row.',
    '5. Existing personal numbers can be skipped or updated during import.',
  ];
  lines.forEach((l, i) => { const r = help.addRow([l]); if (i === 0) r.font = { bold: true, size: 14, color: { argb: NAVY } }; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function writeTemplate(filePath, lang) { fs.writeFileSync(filePath, await templateBuffer(lang)); }

/**
 * report = { title, subtitle, meta: [[label, value]], columns: [{label, type}], rows: [[...]], rtl, sheetName,
 *            header: Buffer|dataURL (letterhead image), principal: { name, title, signLabel } }
 */
async function reportBuffer(report) {
  const rtl = report.rtl !== false;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Al Hidd Control';
  wb.created = new Date();
  const ws = wb.addWorksheet((report.sheetName || 'Report').slice(0, 30).replace(/[\\/?*[\]:]/g, ' '), {
    views: [{ rightToLeft: rtl }],
    pageSetup: { paperSize: 9, orientation: report.columns.length > 7 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const n = Math.max(report.columns.length, 1);
  // column widths first (needed to size the letterhead)
  const widths = report.columns.map((col, i) => {
    let w = String(col.label).length + 4;
    for (const row of report.rows.slice(0, 300)) w = Math.max(w, String(row[i] ?? '').length + 3);
    return Math.min(Math.max(w, 10), 45);
  });
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  let r = 1;
  const img = toImage(report.header);
  if (img) {
    const totalPx = widths.reduce((a, w) => a + w * 7.2, 0);
    const width = Math.min(totalPx, 1100);
    const height = width / img.ratio;
    const rowsNeeded = Math.ceil(height / 20) + 1;
    const id = wb.addImage({ buffer: img.buffer, extension: img.ext });
    ws.addImage(id, { tl: { col: 0, row: 0 }, ext: { width, height }, editAs: 'oneCell' });
    r = rowsNeeded + 1;
  }
  const titleRow = (text, opts) => {
    ws.mergeCells(r, 1, r, n);
    const c = ws.getCell(r, 1);
    c.value = text;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    Object.assign(c, opts);
    r++;
  };
  if (report.org && !img) titleRow(report.org, { font: { bold: true, size: 12, color: { argb: NAVY } } });
  titleRow(report.title, { font: { bold: true, size: 16, color: { argb: NAVY } } });
  if (report.subtitle) titleRow(report.subtitle, { font: { size: 11, color: { argb: 'FF555555' } } });
  for (const [k, v] of report.meta || []) titleRow(`${k}: ${v}`, { font: { size: 10, color: { argb: 'FF555555' } } });
  r++;
  const head = ws.getRow(r);
  report.columns.forEach((col, i) => {
    const c = head.getCell(i + 1);
    c.value = col.label;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = { bottom: { style: 'medium', color: { argb: GOLD } } };
  });
  head.height = 24;
  const headerRowNo = r;
  r++;
  report.rows.forEach((row, ri) => {
    const xr = ws.getRow(r++);
    row.forEach((v, i) => {
      const c = xr.getCell(i + 1);
      const col = report.columns[i] || {};
      c.value = v == null ? '' : (col.type === 'number' && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v);
      if (col.type === 'text-id') c.numFmt = '@';
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.border = { bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } } };
      if (ri % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F4EC' } };
    });
  });
  if (report.footerRow) {
    const xr = ws.getRow(r++);
    report.footerRow.forEach((v, i) => {
      const c = xr.getCell(i + 1);
      c.value = v ?? '';
      c.font = { bold: true };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFE6D2' } };
      c.alignment = { horizontal: 'center' };
    });
  }
  if (report.principal && report.principal.name) {
    r += 2;
    const span = Math.min(n, 3);
    const startCol = rtl ? Math.max(1, n - span + 1) : 1; // signature on the left side of the page
    const block = (text, font) => {
      ws.mergeCells(r, startCol, r, startCol + span - 1);
      const c = ws.getCell(r, startCol);
      c.value = text; c.font = font; c.alignment = { horizontal: 'center' };
      r++;
    };
    block(report.principal.name, { bold: true, size: 12, color: { argb: NAVY } });
    block(report.principal.title, { size: 11 });
    r++;
    block(`${report.principal.signLabel || 'التوقيع'}: ____________________`, { size: 11 });
  }
  ws.autoFilter = { from: { row: headerRowNo, column: 1 }, to: { row: headerRowNo, column: n } };
  ws.views = [{ rightToLeft: rtl, state: 'frozen', ySplit: headerRowNo }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function writeReport(filePath, report) { fs.writeFileSync(filePath, await reportBuffer(report)); }

function toImage(src) {
  if (!src) return null;
  let buffer; let ext = 'jpeg';
  if (Buffer.isBuffer(src)) buffer = src;
  else {
    const m = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(String(src));
    if (!m) return null;
    ext = m[1] === 'png' ? 'png' : 'jpeg';
    buffer = Buffer.from(m[2], 'base64');
  }
  if (buffer[0] === 0x89) ext = 'png';
  const dim = imageSize(buffer);
  return dim ? { buffer, ext, ratio: dim.w / dim.h } : null;
}

/** Minimal PNG/JPEG dimension reader. */
function imageSize(b) {
  if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o < b.length) {
      if (b[o] !== 0xff) { o++; continue; }
      const marker = b[o + 1];
      const len = b.readUInt16BE(o + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { h: b.readUInt16BE(o + 5), w: b.readUInt16BE(o + 7) };
      o += 2 + len;
    }
  }
  return null;
}

module.exports = { readTeachersFile, readTeachersBuffer, writeTemplate, templateBuffer, writeReport, reportBuffer, detectHeader, imageSize };
