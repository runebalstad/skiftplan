// Date helpers. Calendar days are local dates at noon so DST never shifts a day.

export const MONTHS = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
export const WEEKDAYS = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
export const WEEKDAYS_SHORT = ['M', 'T', 'O', 'T', 'F', 'L', 'S'];

export function day(y, m, d) {
  return new Date(y, m, d, 12);
}

export function today() {
  const n = new Date();
  return day(n.getFullYear(), n.getMonth(), n.getDate());
}

export function addDays(date, n) {
  return day(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

/** Whole days from a to b (b - a). */
export function diffDays(a, b) {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86400000);
}

export function sameDay(a, b) {
  return diffDays(a, b) === 0;
}

/** Monday = 0 … Sunday = 6 */
export function weekdayIndex(date) {
  return (date.getDay() + 6) % 7;
}

export function daysInMonth(y, m) {
  return new Date(y, m + 1, 0).getDate();
}

export function isoWeek(date) {
  const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
}

export function dayOfYear(date) {
  return diffDays(day(date.getFullYear(), 0, 1), date) + 1;
}

export function daysInYear(year) {
  return diffDays(day(year, 0, 1), day(year + 1, 0, 1));
}

export function toKey(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function fromKey(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return day(y, m - 1, d);
}

export function isValidKey(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key))) return false;
  return toKey(fromKey(key)) === key;
}

export function formatLong(date) {
  return `${WEEKDAYS[weekdayIndex(date)]} ${date.getDate()}. ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatShort(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(date.getDate())}.${p(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** "HH:MM" -> minutes after midnight */
export function parseTime(s) {
  const [h, m] = String(s).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
