// School calendar (skolerute) shown as an option, from the 2027 shift plan.
// Week holidays run Monday to Sunday.
import { day, addDays, toKey } from './dates.js';

const RANGES = {
  '2027': {
    name: 'Skolerute 2027',
    items: [
      ['2027-01-01', '2027-01-03', 'Juleferie'],
      ['2027-01-04', null, 'Skolestart'],
      ['2027-01-18', null, 'Elevfri / planleggingsdag'],
      ['2027-02-15', '2027-02-21', 'Vinterferie'],
      ['2027-03-22', '2027-03-28', 'Påskeferie'],
      ['2027-04-30', null, 'Elevfri / planleggingsdag'],
      ['2027-05-07', null, 'Skolefri'],
      ['2027-06-24', null, 'Siste skoledag'],
      ['2027-06-25', '2027-08-18', 'Sommerferie'],
      ['2027-08-19', null, 'Skolestart'],
      ['2027-09-20', null, 'Elevfri / planleggingsdag'],
      ['2027-10-11', '2027-10-17', 'Høstferie'],
      ['2027-11-12', null, 'Elevfri / planleggingsdag'],
      ['2027-12-21', null, 'Siste skoledag før jul'],
      ['2027-12-22', '2027-12-31', 'Juleferie'],
    ],
  },
};

let index = null;
function build() {
  index = new Map();
  for (const cal of Object.values(RANGES)) {
    for (const [from, to, name] of cal.items) {
      const [y, m, d] = from.split('-').map(Number);
      let cur = day(y, m - 1, d);
      const last = to ? (() => { const [a, b, c] = to.split('-').map(Number); return day(a, b - 1, c); })() : cur;
      // Ferie spans are marked as "free" days; single days are notes.
      const holiday = !!to || /fri/i.test(name);
      for (let i = 0; cur <= last && i < 400; i++, cur = addDays(cur, 1)) {
        index.set(toKey(cur), { name, kind: holiday ? 'school-free' : 'school', first: i === 0 });
      }
    }
  }
}

/** {name, kind: 'school-free'|'school', first} for the day, or null. */
export function schoolDay(date) {
  if (!index) build();
  return index.get(toKey(date)) || null;
}
