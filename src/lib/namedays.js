// Norwegian name days. The list itself is not shipped with the app: it is
// fetched from webapi.no on first use and cached on the device.

export const NAMEDAYS_URL = 'https://webapi.no/api/v1/namedays';

let NAMEDAYS = {};

/** Turns webapi.no's response into {'MM-DD': [names]}, or null if it looks wrong. */
export function parseNamedays(body) {
  const list = Array.isArray(body) ? body : body && Array.isArray(body.data) ? body.data : null;
  if (!list || list.length < 300) return null;
  const out = {};
  for (const it of list) {
    const m = Number(it && it.month);
    const d = Number(it && it.day);
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31) || !Array.isArray(it.names)) return null;
    const names = it.names.filter((n) => typeof n === 'string' && n.length < 40).map((n) => n.trim()).filter(Boolean);
    out[`${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`] = names;
  }
  return out;
}

export function setNamedays(map) {
  NAMEDAYS = map && typeof map === 'object' ? map : {};
}

export function hasNamedays() {
  return Object.keys(NAMEDAYS).length > 0;
}

export function namesFor(date) {
  const p = (n) => String(n).padStart(2, '0');
  return NAMEDAYS[`${p(date.getMonth() + 1)}-${p(date.getDate())}`] || [];
}
