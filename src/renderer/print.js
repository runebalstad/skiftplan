import { h, clear, inkOn } from './ui.js';
import { state, teamById } from './state.js';
import { MONTHS, WEEKDAYS, day, addDays, weekdayIndex, daysInMonth, isoWeek, capitalize } from '../lib/dates.js';
import { shiftFor } from '../lib/shifts.js';
import { isRedDay, specialDaysOn } from '../lib/holidays.js';

const root = () => document.getElementById('print-root');

function legend() {
  return h('ul', { class: 'p-legend' }, state.data.shifts.map((s) =>
    h('li', null, h('span', { style: { background: s.color } }), `${s.name} ${s.start}–${s.end}${s.weekendStart ? `, helg ${s.weekendStart}–${s.weekendEnd}` : ''}`)));
}

export function printYear(year, teamId) {
  const team = teamById(teamId);
  const t = h('table', { class: 'p-year' });
  t.append(h('tr', null, h('th'), Array.from({ length: 31 }, (_, i) => h('th', null, i + 1))));
  for (let m = 0; m < 12; m++) {
    const tr = h('tr', null, h('th', { class: 'p-month' }, capitalize(MONTHS[m])));
    for (let i = 1; i <= 31; i++) {
      if (i > daysInMonth(year, m)) {
        tr.append(h('td', { class: 'none' }));
        continue;
      }
      const d = day(year, m, i);
      const s = shiftFor(state.data, teamId, d);
      tr.append(h('td', {
        class: `${isRedDay(d) ? 'red' : ''} ${weekdayIndex(d) >= 5 ? 'we' : ''}`,
        style: s ? { background: s.color, color: inkOn(s.color) } : null,
      }, h('small', null, 'MTOTFLS'[weekdayIndex(d)]), i));
    }
    t.append(tr);
  }
  clear(root(), h('section', { class: 'p-page' },
    h('header', null, h('h1', null, String(year)), h('h2', null, team ? team.name : '')),
    t, legend()));
}

export function printMonths(year, fromMonth, count, teamId) {
  const team = teamById(teamId);
  const pages = [];
  for (let k = 0; k < count; k++) {
    const first = day(year, fromMonth + k, 1);
    const y = first.getFullYear();
    const m = first.getMonth();
    const start = addDays(first, -weekdayIndex(first));
    const weeks = Math.ceil((weekdayIndex(first) + daysInMonth(y, m)) / 7);
    const t = h('table', { class: 'p-month-grid' });
    t.append(h('tr', null, h('th', { class: 'wk' }), WEEKDAYS.map((w) => h('th', null, capitalize(w)))));
    for (let w = 0; w < weeks; w++) {
      const mon = addDays(start, w * 7);
      const tr = h('tr', null, h('td', { class: 'wk' }, isoWeek(mon)));
      for (let i = 0; i < 7; i++) {
        const d = addDays(mon, i);
        const s = shiftFor(state.data, teamId, d);
        const names = specialDaysOn(d).filter((x) => x.kind === 'holiday' || state.data.settings.showObservances).map((x) => x.name);
        tr.append(h('td', { class: `${d.getMonth() !== m ? 'out' : ''} ${isRedDay(d) ? 'red' : ''}` },
          h('b', null, d.getDate()),
          names.length ? h('small', null, names.join(', ')) : null,
          s ? h('span', { class: 'p-strip', style: { background: s.color, color: inkOn(s.color) } }, s.name) : null));
      }
      t.append(tr);
    }
    pages.push(h('section', { class: 'p-page' },
      h('header', null, h('h1', null, `${capitalize(MONTHS[m])} ${y}`), h('h2', null, team ? team.name : '')),
      t, legend()));
  }
  clear(root(), pages);
}
