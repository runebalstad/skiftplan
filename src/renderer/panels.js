import { h, clear, icons, iconButton, inkOn } from './ui.js';
import { state, commit, teamById } from './state.js';
import {
  today, addDays, diffDays, dayOfYear, daysInYear, isoWeek, formatLong, capitalize, toKey, fromKey, WEEKDAYS, weekdayIndex, sameDay, day,
} from '../lib/dates.js';
import { shiftFor, teamsWorkingAt, dayRoster, shiftTimes } from '../lib/shifts.js';
import { namesFor } from '../lib/namedays.js';
import { specialDaysOn } from '../lib/holidays.js';
import { editCountdown, editFriend } from './dialogs.js';
import { weatherSummary } from './weather.js';
import { eventsOn, eventTime } from './calendars.js';

const pad = (n) => String(n).padStart(2, '0');

// --- Countdowns ---------------------------------------------------------------

/** Next occurrence of a countdown (yearly ones roll forward), or null if past. */
export function nextOccurrence(c, from = today()) {
  let d = fromKey(c.date);
  if (c.repeat) {
    d = day(from.getFullYear(), d.getMonth(), d.getDate());
    if (diffDays(from, d) < 0) d = day(from.getFullYear() + 1, d.getMonth(), d.getDate());
  }
  return diffDays(from, d) < 0 ? null : d;
}

function daysText(n) {
  if (n === 0) return 'i dag';
  if (n === 1) return 'i morgen';
  return `${n} dager`;
}

// --- Left panel -----------------------------------------------------------------

export function renderLeft(root) {
  const { data } = state;
  const now = new Date();
  const d = today();
  const mine = teamById(data.myTeam);
  const shift = shiftFor(data, data.myTeam, d);

  let nextShift = null;
  for (let i = 1; i <= 60 && !nextShift; i++) {
    const s = shiftFor(data, data.myTeam, addDays(d, i));
    if (s) nextShift = { s, d: addDays(d, i), i };
  }

  const names = data.settings.showNamedays ? namesFor(d) : [];
  const left = daysInYear(d.getFullYear()) - dayOfYear(d);

  const countdowns = data.countdowns
    .filter((c) => c.show)
    .map((c) => ({ c, d: nextOccurrence(c) }))
    .filter((x) => x.d)
    .sort((a, b) => a.d - b.d);

  clear(
    root,
    h(
      'section',
      { class: 'today' },
      h('div', { class: 'clock', id: 'clock' }, `${pad(now.getHours())}:${pad(now.getMinutes())}`),
      h(
        'button',
        {
          class: 'today-date link',
          title: 'Les om dagen på Wikipedia',
          onclick: () => window.skiftplan.openExternal(`https://no.wikipedia.org/wiki/${d.getDate()}._${['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'][d.getMonth()]}`),
        },
        capitalize(formatLong(d)),
      ),
      h('p', { class: 'today-meta' }, `Uke ${isoWeek(d)}, dag ${dayOfYear(d)}. ${left === 0 ? 'Siste dag i året.' : `${left} dager igjen av året.`}`),
      specialDaysOn(d).map((s) => h('p', { class: `today-special ${s.kind}` }, s.name)),
      names.length ? h('p', { class: 'today-names' }, `${names.join(' og ').replace(/ og (?=.* og )/g, ', ')} har navnedag.`) : null,
      h(
        'div',
        { class: 'today-shift', style: shift ? { background: shift.color, color: inkOn(shift.color) } : null, 'data-off': shift ? null : '' },
        h('span', null, mine ? mine.name : ''),
        h('b', null, shift ? `${shift.name} ${shiftTimes(shift, d).start}–${shiftTimes(shift, d).end}` : 'Fri i dag'),
      ),
      nextShift && !shift
        ? h('p', { class: 'today-next' }, `Neste vakt: ${nextShift.s.name.toLowerCase()} ${nextShift.i === 1 ? 'i morgen' : `${WEEKDAYS[weekdayIndex(nextShift.d)]} ${nextShift.d.getDate()}.`}`)
        : null,
      weatherSummary(),
    ),
    h(
      'section',
      { class: 'panel countdowns' },
      h('header', null, h('h2', null, 'Nedtellinger'), iconButton(icons.plus, 'Ny nedtelling', () => editCountdown())),
      countdowns.length
        ? h(
            'ul',
            null,
            countdowns.map(({ c, d: when }) =>
              h(
                'li',
                null,
                h('button', { class: 'row', onclick: () => editCountdown(c) },
                  h('span', null, c.name),
                  h('b', null, daysText(diffDays(today(), when)))),
              ),
            ),
          )
        : h('button', { class: 'empty-action', onclick: () => editCountdown() }, 'Legg til en dato du gleder deg til'),
    ),
    h(
      'section',
      { class: 'panel legend' },
      h('ul', null, data.shifts.map((s) =>
        h('li', null, h('span', { class: 'swatch', style: { background: s.color } }), h('span', null, s.name), h('small', null, `${s.start}–${s.end}`, s.weekendStart ? h('span', { class: 'weekend-time' }, `helg ${s.weekendStart}–${s.weekendEnd}`) : null)),
      )),
    ),
  );
}

/** Updates only the clock text so the panel is not rebuilt every second. */
export function tickClock() {
  const el = document.getElementById('clock');
  if (!el) return;
  const now = new Date();
  el.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

// --- Right panel ----------------------------------------------------------------

export function renderRight(root) {
  const { data, ui } = state;
  const d = ui.selected;
  const key = toKey(d);
  const working = teamsWorkingAt(data, new Date());
  const workingIds = new Set(working.map((w) => w.team.id));

  const note = h('textarea', {
    class: 'note',
    placeholder: 'Skriv en merknad for dagen',
    rows: 3,
    oninput: (e) => {
      const v = e.target.value;
      if (v.trim()) data.notes[key] = v;
      else delete data.notes[key];
      saveQuietly();
    },
  });
  note.value = data.notes[key] || '';

  const upcoming = Object.entries(data.notes)
    .map(([k, v]) => ({ d: fromKey(k), v }))
    .filter((n) => diffDays(today(), n.d) >= 0)
    .sort((a, b) => a.d - b.d)
    .slice(0, 6);

  const friendsByTeam = data.teams
    .map((t) => ({ t, list: data.friends.filter((f) => f.team === t.id) }))
    .filter((x) => x.list.length);

  clear(
    root,
    h(
      'section',
      { class: 'panel day' },
      h('h2', null, sameDay(d, today()) ? 'I dag' : capitalize(formatLong(d))),
      h(
        'ul',
        { class: 'roster' },
        dayRoster(data, d).map(({ team, shift }) =>
          h(
            'li',
            { class: team.id === ui.team ? 'current' : '' },
            h('button', { class: 'row', title: `Vis ${team.name}`, onclick: () => { ui.team = team.id; commit(); } },
              h('span', { class: 'swatch', style: { background: shift ? shift.color : 'transparent' } }),
              h('span', null, team.name),
              h('small', null, shift ? shift.name : 'Fri')),
          ),
        ),
      ),
      eventsOn(d).length
        ? h('ul', { class: 'day-events' }, eventsOn(d).map((ev) => h('li', { title: ev.calendar },
            h('span', { class: 'swatch', style: { background: ev.color } }),
            h('span', null, ev.title, ev.location ? h('small', null, ev.location) : null),
            h('b', null, ev.allDay ? 'Hele dagen' : eventTime(ev) || 'fortsetter'))))
        : null,
      note,
    ),
    h(
      'section',
      { class: 'panel friends' },
      h('header', null, h('h2', null, 'Venner'), iconButton(icons.plus, 'Legg til venn', () => editFriend())),
      friendsByTeam.length
        ? friendsByTeam.map(({ t, list }) =>
            h(
              'div',
              { class: `friend-group ${workingIds.has(t.id) ? 'at-work' : ''}` },
              h('h3', null, t.name, workingIds.has(t.id) ? h('small', null, 'på jobb nå') : null),
              h('ul', null, list.map((f) => h('li', null, h('button', { class: 'row', onclick: () => editFriend(f) }, f.name)))),
            ),
          )
        : h('button', { class: 'empty-action', onclick: () => editFriend() }, 'Legg inn venner og se hvilket skift de går'),
    ),
    upcoming.length
      ? h(
          'section',
          { class: 'panel notes' },
          h('h2', null, 'Merknader'),
          h('ul', null, upcoming.map((n) =>
            h('li', null, h('button', {
              class: 'row',
              onclick: () => {
                ui.selected = n.d;
                ui.cursor = day(n.d.getFullYear(), n.d.getMonth(), 1);
                commit();
              },
            }, h('b', null, `${n.d.getDate()}.${n.d.getMonth() + 1}.`), h('span', null, n.v.split('\n')[0]))),
          )),
        )
      : null,
  );
}

let quietTimer;
/** Saves a note without re-rendering, so the textarea keeps focus and caret. */
function saveQuietly() {
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => {
    window.skiftplan.save(state.data);
    document.dispatchEvent(new CustomEvent('notes-changed'));
  }, 400);
}

// --- Status bar ------------------------------------------------------------------

export function renderOnDuty(el) {
  const working = teamsWorkingAt(state.data, new Date());
  if (!working.length) {
    clear(el, 'Ingen lag på jobb nå');
    el.title = '';
    return;
  }
  clear(
    el,
    working.map(({ team, shift }) =>
      h('span', { class: 'duty' }, h('span', { class: 'dot', style: { background: shift.color } }), `${team.name} på jobb`),
    ),
  );
  const friends = state.data.friends.filter((f) => working.some((w) => w.team.id === f.team)).map((f) => f.name);
  el.title = friends.length ? `På jobb nå: ${friends.join(', ')}` : '';
}
