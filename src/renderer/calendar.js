import { h, clear, inkOn } from './ui.js';
import { state, commit, teamById } from './state.js';
import {
  MONTHS, WEEKDAYS, day, addDays, sameDay, today, weekdayIndex, daysInMonth, isoWeek, toKey, formatLong, capitalize,
} from '../lib/dates.js';
import { shiftFor, dayRoster, shiftTimes } from '../lib/shifts.js';
import { schoolDay } from '../lib/school.js';
import { isRedDay, specialDaysOn } from '../lib/holidays.js';
import { prepareRange, eventsOn, eventTime } from './calendars.js';

const shiftTime = (s, d) => {
  const t = shiftTimes(s, d);
  return `${t.start.replace(':00', '')}–${t.end.replace(':00', '')}`;
};

/** Holidays, observances and (if turned on) the school calendar for a day. */
export function dayLabels(d) {
  const { settings } = state.data;
  const list = specialDaysOn(d).filter((x) => x.kind === 'holiday' || settings.showObservances);
  const school = settings.showSchool ? schoolDay(d) : null;
  if (school) list.push({ name: school.name, kind: school.kind, first: school.first });
  return list;
}

/** Month grid: weeks as rows, Monday first. Shift strips join across consecutive days. */
export function renderMonth(root) {
  const { data, ui } = state;
  const y = ui.cursor.getFullYear();
  const m = ui.cursor.getMonth();
  const first = day(y, m, 1);
  const start = addDays(first, -weekdayIndex(first));
  const weeks = Math.ceil((weekdayIndex(first) + daysInMonth(y, m)) / 7);
  const now = today();

  prepareRange(start, addDays(start, weeks * 7));
  const grid = h('div', { class: 'month', style: { gridTemplateRows: `auto repeat(${weeks}, 1fr)` } });
  grid.append(h('div', { class: 'month-head wk' }, 'Uke'));
  for (let i = 0; i < 7; i++) grid.append(h('div', { class: `month-head ${i === 6 ? 'red' : ''}` }, capitalize(WEEKDAYS[i])));

  for (let w = 0; w < weeks; w++) {
    const monday = addDays(start, w * 7);
    grid.append(h('div', { class: 'wk-num' }, isoWeek(monday)));
    for (let i = 0; i < 7; i++) {
      const d = addDays(monday, i);
      const shift = shiftFor(data, ui.team, d);
      const outside = d.getMonth() !== m;
      // A run of the same shift is drawn once, from its first day in the week.
      const sameAs = (k) => {
        const o = addDays(monday, k);
        return shift && (o.getMonth() !== m) === outside && shiftFor(data, ui.team, o)?.code === shift.code && shiftTime(shift, o) === shiftTime(shift, d);
      };
      const runStart = shift && !(i > 0 && sameAs(i - 1));
      let span = 1;
      while (runStart && i + span < 7 && sameAs(i + span)) span++;
      const specials = dayLabels(d);
      const note = data.notes[toKey(d)];

      const cell = h(
        'button',
        {
          class: [
            'cell',
            outside && 'outside',
            isRedDay(d) && 'red',
            sameDay(d, now) && 'is-today',
            sameDay(d, ui.selected) && 'is-selected',
          ].filter(Boolean).join(' '),
          dataset: { date: toKey(d) },
          'aria-label': `${formatLong(d)}${shift ? `, ${shift.name}` : ', fri'}`,
        },
        h('span', { class: 'cell-top' },
          h('span', { class: 'num' }, d.getDate()),
          note ? h('span', { class: 'note-mark', title: note }) : null,
          data.settings.showRoster ? rosterBadges(d) : null),
        h('span', { class: 'cell-body' },
          specials.map((s) => h('span', { class: `special ${s.kind}` }, s.name)),
          eventLines(d),
          note ? h('span', { class: 'note-line' }, note.split('\n')[0]) : null),
        runStart
          ? h(
              'span',
              {
                class: 'strip',
                style: {
                  background: shift.color,
                  color: inkOn(shift.color),
                  right: `calc(${-(span - 1)} * (100% + 1px) + 6px)`,
                },
              },
              h('span', null, shift.name, h('small', null, shiftTime(shift, d))),
            )
          : null,
      );
      grid.append(cell);
    }
  }

  const specialList = [];
  for (let i = 1; i <= daysInMonth(y, m); i++) {
    const d = day(y, m, i);
    for (const s of dayLabels(d)) {
      // A school holiday spanning many days is listed once, on its first day.
      if (s.kind === 'school-free' && !(s.first || i === 1)) continue;
      specialList.push({ d, ...s });
    }
  }

  clear(
    root,
    grid,
    specialList.length
      ? h(
          'ul',
          { class: 'month-specials' },
          specialList.map((s) => h('li', { class: s.kind }, h('b', null, `${s.d.getDate()}.`), s.name)),
        )
      : null,
  );
}

/** Small team letters, coloured by the shift each team works that day. */
function rosterBadges(d) {
  const { data, ui } = state;
  const roster = dayRoster(data, d).filter((r) => r.shift);
  const order = new Map(data.shifts.map((s, i) => [s.code, i]));
  roster.sort((a, b) => order.get(a.shift.code) - order.get(b.shift.code));
  return h('span', { class: 'roster-badges' }, roster.map(({ team, shift }) => {
    const friends = data.friends.filter((f) => f.team === team.id).map((f) => f.name);
    return h('span', {
      class: `badge ${team.id === ui.team ? 'viewed' : ''} ${friends.length ? 'has-friends' : ''}`,
      style: { background: shift.color, color: inkOn(shift.color) },
      title: `${team.name}: ${shift.name}${friends.length ? ` (${friends.join(', ')})` : ''}`,
    }, team.id.length <= 2 ? team.id : team.name.slice(0, 2));
  }));
}

function eventLines(d) {
  const list = eventsOn(d);
  if (!list.length) return null;
  const shown = list.slice(0, 3);
  return [
    shown.map((ev) => h('span', { class: `event ${ev.allDay ? 'all-day' : ''}`, style: { '--ev': ev.color }, title: `${ev.calendar}: ${ev.title}${ev.location ? `, ${ev.location}` : ''}` },
      eventTime(ev) ? h('b', null, eventTime(ev)) : null, ev.title)),
    list.length > 3 ? h('span', { class: 'event more' }, `+${list.length - 3} til`) : null,
  ];
}

/** Year: one row per month, one column per day of month. */
export function renderYear(root) {
  const { data, ui } = state;
  const y = ui.cursor.getFullYear();
  const now = today();
  prepareRange(day(y, 0, 1), day(y + 1, 0, 1));
  const table = h('div', { class: 'year' });
  table.append(h('div', { class: 'year-corner' }));
  for (let i = 1; i <= 31; i++) table.append(h('div', { class: 'year-head' }, i));

  for (let m = 0; m < 12; m++) {
    table.append(
      h('button', {
        class: 'year-month',
        onclick: () => {
          ui.cursor = day(y, m, 1);
          ui.view = 'month';
          data.settings.view = 'month';
          commit();
        },
      }, capitalize(MONTHS[m])),
    );
    const dim = daysInMonth(y, m);
    for (let i = 1; i <= 31; i++) {
      if (i > dim) {
        table.append(h('div', { class: 'yc empty' }));
        continue;
      }
      const d = day(y, m, i);
      const shift = shiftFor(data, ui.team, d);
      const wd = weekdayIndex(d);
      table.append(
        h(
          'button',
          {
            class: [
              'yc',
              isRedDay(d) && 'red',
              wd >= 5 && 'weekend',
              sameDay(d, now) && 'is-today',
              sameDay(d, ui.selected) && 'is-selected',
              (data.notes[toKey(d)] || eventsOn(d).length) && 'has-note',
            ].filter(Boolean).join(' '),
            dataset: { date: toKey(d) },
            style: shift ? { background: shift.color, color: inkOn(shift.color) } : null,
            'aria-label': `${formatLong(d)}${shift ? `, ${shift.name}` : ', fri'}`,
          },
          h('span', { class: 'wd' }, 'MTOTFLS'[wd]),
          i,
        ),
      );
    }
  }
  clear(root, table);
}

/** Content for the hover card: every team's shift that day, friends, red days, note. */
export function dayCard(d) {
  const { data } = state;
  const specials = dayLabels(d);
  const note = data.notes[toKey(d)];
  return h(
    'div',
    null,
    h('div', { class: 'tip-date' }, capitalize(formatLong(d))),
    specials.length ? h('div', { class: 'tip-specials' }, specials.map((s) => h('span', { class: s.kind }, s.name))) : null,
    h(
      'table',
      { class: 'tip-roster' },
      dayRoster(data, d).map(({ team, shift }) => {
        const friends = data.friends.filter((f) => f.team === team.id).map((f) => f.name);
        return h(
          'tr',
          { class: team.id === state.ui.team ? 'current' : '' },
          h('th', null, team.name),
          h('td', null, shift ? h('span', { class: 'dot', style: { background: shift.color } }) : null, shift ? shift.name : 'Fri'),
          h('td', { class: 'tip-friends' }, friends.join(', ')),
        );
      }),
    ),
    eventsOn(d).length
      ? h('ul', { class: 'tip-events' }, eventsOn(d).map((ev) => h('li', null,
          h('span', { class: 'dot', style: { background: ev.color } }),
          eventTime(ev) ? h('b', null, `${eventTime(ev)} `) : null, ev.title)))
      : null,
    note ? h('p', { class: 'tip-note' }, note) : null,
  );
}

export function statusFor(d) {
  const team = teamById(state.ui.team);
  const shift = shiftFor(state.data, state.ui.team, d);
  if (!team) return '';
  return `${team.name} har ${shift ? shift.name.toLowerCase() : 'fri'} ${formatLong(d)}`;
}
