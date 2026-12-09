'use strict';
// All times are stored as local wall-clock strings: "YYYY-MM-DD HH:MM:SS".
const pad = (n) => String(n).padStart(2, '0');

function fmtDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fmtDateTime(d) {
  return `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function parseDateTime(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}
function parseDate(s) { return parseDateTime(s); }
/** Minutes between two datetime strings (floored, never negative). */
function diffMinutes(a, b) {
  const da = parseDateTime(a), db = parseDateTime(b);
  if (!da || !db) return 0;
  return Math.max(0, Math.floor((db - da) / 60000));
}
/** "HH:MM" -> minutes since midnight */
function hmToMin(hm) {
  if (!hm) return null;
  const [h, m] = String(hm).split(':').map(Number);
  return h * 60 + (m || 0);
}
/** minutes since midnight of a datetime string */
function minuteOfDay(s) {
  const d = parseDateTime(s);
  return d ? d.getHours() * 60 + d.getMinutes() : null;
}
function addDays(dateStr, n) {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}
function eachDate(from, to) {
  const out = [];
  if (!from || !to || from > to) return out;
  let cur = from;
  let guard = 0;
  while (cur <= to && guard++ < 2000) { out.push(cur); cur = addDays(cur, 1); }
  return out;
}
function weekday(dateStr) { return parseDate(dateStr).getDay(); } // 0 = Sunday
function minutesToHM(min) {
  min = Math.max(0, Math.round(min || 0));
  return `${Math.floor(min / 60)}:${pad(min % 60)}`;
}
const now = () => new Date();
const today = () => fmtDate(new Date());
const nowStr = () => fmtDateTime(new Date());

module.exports = {
  pad, fmtDate, fmtDateTime, parseDateTime, parseDate, diffMinutes, hmToMin, minuteOfDay,
  addDays, eachDate, weekday, minutesToHM, now, today, nowStr,
};
