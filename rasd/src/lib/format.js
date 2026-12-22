const pad = (n) => String(n).padStart(2, '0');
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const toDate = (s) => { if (!s) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const hm = (s) => (s ? s.slice(11, 16) : '—');
export function fmtTime12(s, lang) {
  if (!s) return '—';
  const [h, m] = s.slice(11, 16).split(':').map(Number);
  const ap = h >= 12 ? (lang === 'en' ? 'PM' : 'م') : (lang === 'en' ? 'AM' : 'ص');
  return `${pad(((h + 11) % 12) + 1)}:${pad(m)} ${ap}`;
}
export function dur(min, lang = 'ar') {
  if (min == null) return '—';
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60); const m = min % 60;
  return `${h}:${pad(m)}`;
}
export function durLong(min, lang = 'ar') {
  min = Math.max(0, Math.round(min || 0));
  const h = Math.floor(min / 60); const m = min % 60;
  if (lang === 'en') return `${h ? `${h} h ` : ''}${m} min`;
  const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const ms = m === 0 ? '0 دقيقة' : m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتان' : m <= 10 ? `${m} دقائق` : `${m} دقيقة`;
  if (!h) return ms;
  return m ? `${hs} و${ms}` : hs;
}
export const hours1 = (min) => Math.round(((min || 0) / 60) * 10) / 10;
export const locale = (lang) => (lang === 'en' ? 'en-GB' : 'ar-BH-u-nu-latn');
export function fmtDateLong(d, lang) {
  return new Intl.DateTimeFormat(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}
export function fmtDate(s, lang) {
  if (!s) return '—';
  return new Intl.DateTimeFormat(locale(lang), { day: '2-digit', month: '2-digit', year: 'numeric' }).format(toDate(s));
}
export const fmtDateTime = (s, lang) => (s ? `${fmtDate(s, lang)} ${s.slice(11, 16)}` : '—');
export const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
export const startOfWeek = (s) => { const d = toDate(s); return addDays(s, -d.getDay()); };
