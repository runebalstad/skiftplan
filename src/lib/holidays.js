import { day, addDays, weekdayIndex, toKey } from './dates.js';

/** Easter Sunday (Gregorian), anonymous algorithm. */
export function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const dd = ((h + l - 7 * m + 114) % 31) + 1;
  return day(year, month - 1, dd);
}

/** Norwegian public holidays (helligdager). Ordinary Sundays are handled by isRedDay. */
export function publicHolidays(year) {
  const e = easter(year);
  return [
    [day(year, 0, 1), '1. nyttårsdag'],
    [addDays(e, -7), 'Palmesøndag'],
    [addDays(e, -3), 'Skjærtorsdag'],
    [addDays(e, -2), 'Langfredag'],
    [e, '1. påskedag'],
    [addDays(e, 1), '2. påskedag'],
    [day(year, 4, 1), 'Offentlig høytidsdag'],
    [day(year, 4, 17), 'Grunnlovsdag'],
    [addDays(e, 39), 'Kristi himmelfartsdag'],
    [addDays(e, 49), '1. pinsedag'],
    [addDays(e, 50), '2. pinsedag'],
    [day(year, 11, 25), '1. juledag'],
    [day(year, 11, 26), '2. juledag'],
  ].map(([date, name]) => ({ date, name, kind: 'holiday' }));
}

/** weekday: Monday=0..Sunday=6; n is 1-based, -1 = last in month */
export function nthWeekday(year, month, weekday, n) {
  if (n > 0) {
    const first = day(year, month, 1);
    const offset = (weekday - weekdayIndex(first) + 7) % 7;
    return day(year, month, 1 + offset + (n - 1) * 7);
  }
  const last = day(year, month + 1, 0);
  return addDays(last, -((weekdayIndex(last) - weekday + 7) % 7));
}

/** Flag days and other observances (merkedager). */
export function observances(year) {
  const e = easter(year);
  const list = [
    [day(year, 1, 6), 'Samefolkets dag'],
    [day(year, 1, 14), 'Valentinsdag'],
    [nthWeekday(year, 1, 6, 2), 'Morsdag'],
    [addDays(e, -49), 'Fastelavnssøndag'],
    [day(year, 2, 8), 'Kvinnedagen'],
    [day(year, 4, 8), 'Frigjøringsdagen'],
    [day(year, 5, 7), 'Unionsoppløsningen'],
    [day(year, 5, 23), 'Sankthansaften'],
    [day(year, 6, 29), 'Olsokdagen'],
    [day(year, 9, 31), 'Halloween'],
    [nthWeekday(year, 10, 6, 2), 'Farsdag'],
    [day(year, 11, 13), 'Luciadagen'],
    [day(year, 11, 24), 'Julaften'],
    [day(year, 11, 31), 'Nyttårsaften'],
    [nthWeekday(year, 2, 6, -1), 'Sommertid begynner'],
    [nthWeekday(year, 9, 6, -1), 'Sommertid slutter'],
  ];
  // Advent: the four Sundays before Christmas Day.
  const xmas = day(year, 11, 25);
  const lastAdvent = addDays(xmas, -(weekdayIndex(xmas) + 1));
  for (let i = 0; i < 4; i++) list.push([addDays(lastAdvent, -7 * (3 - i)), `${i + 1}. søndag i advent`]);
  return list.map(([date, name]) => ({ date, name, kind: 'observance' }));
}

const cache = new Map();

/** Map of 'YYYY-MM-DD' -> [{name, kind}] for a year. */
export function specialDays(year) {
  if (cache.has(year)) return cache.get(year);
  const map = new Map();
  for (const item of [...publicHolidays(year), ...observances(year)]) {
    const k = toKey(item.date);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push({ name: item.name, kind: item.kind });
  }
  cache.set(year, map);
  return map;
}

export function specialDaysOn(date) {
  return specialDays(date.getFullYear()).get(toKey(date)) || [];
}

/** Red day: Sunday or public holiday. */
export function isRedDay(date) {
  if (weekdayIndex(date) === 6) return true;
  return specialDaysOn(date).some((x) => x.kind === 'holiday');
}
