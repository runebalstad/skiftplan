import { h, clear, icons, iconButton, toast } from './ui.js';
import { state, commit } from './state.js';
import { newId } from '../lib/store.js';
import { parseICS, eventsBetween, normalizeCalendarUrl } from '../lib/ical.js';
import { day, addDays, toKey, formatShort } from '../lib/dates.js';

const api = window.skiftplan;
const parsed = new Map(); // calendar id -> events[]
let rangeCache = { key: '', byDay: new Map(), from: null, to: null };
const SYNC_EVERY = 30 * 60 * 1000;

const COLORS = ['#2E8B57', '#C2410C', '#7C3AED', '#0E7490', '#B91C1C', '#A16207', '#BE185D', '#4D7C0F'];

function invalidate() {
  rangeCache = { key: '', byDay: new Map(), from: null, to: null };
}

function store(cal, text) {
  const ics = parseICS(text);
  parsed.set(cal.id, ics.events);
  invalidate();
  return ics;
}

export async function loadCalendars() {
  await Promise.all(state.data.calendars.map(async (cal) => {
    try {
      const text = await api.calRead(cal.id);
      if (text) store(cal, text);
    } catch {
      /* missing cache file: a sync will fetch it */
    }
  }));
}

export async function syncCalendar(cal, { quiet = false } = {}) {
  if (!cal.url) return;
  try {
    const text = await api.calFetch(cal.id, normalizeCalendarUrl(cal.url));
    const ics = store(cal, text);
    cal.lastSync = new Date().toISOString();
    cal.error = '';
    if (!cal.name || cal.name === 'Ny kalender') cal.name = ics.name || cal.name;
  } catch (err) {
    cal.error = String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    if (!quiet) toast(`${cal.name}: ${cal.error}`, 'error');
  }
  commit();
}

export function syncDue() {
  const now = Date.now();
  return Promise.all(state.data.calendars
    .filter((c) => c.url && (!c.lastSync || now - Date.parse(c.lastSync) > SYNC_EVERY))
    .map((c) => syncCalendar(c, { quiet: true })));
}

/** Events per day for a range, cached until calendars change. */
function indexRange(from, to) {
  const key = `${toKey(from)}|${toKey(to)}|${calKey()}`;
  if (rangeCache.key === key) return rangeCache.byDay;
  const byDay = new Map();
  for (const cal of state.data.calendars) {
    if (!cal.show) continue;
    const events = parsed.get(cal.id);
    if (!events) continue;
    for (const ev of eventsBetween(events, from, to)) {
      // Spread multi-day events over each day they touch.
      const first = day(ev.start.getFullYear(), ev.start.getMonth(), ev.start.getDate());
      const endRef = ev.allDay ? new Date(ev.end.getTime() - 1) : new Date(Math.max(ev.start.getTime(), ev.end.getTime() - 1));
      const last = day(endRef.getFullYear(), endRef.getMonth(), endRef.getDate());
      for (let d = first, i = 0; d <= last && i < 62; d = addDays(d, 1), i++) {
        if (d < from || d >= to) continue;
        const k = toKey(d);
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k).push({ ...ev, color: cal.color, calendar: cal.name, continued: i > 0 });
      }
    }
  }
  for (const list of byDay.values()) list.sort((a, b) => (b.allDay - a.allDay) || a.start - b.start);
  rangeCache = { key, byDay, from, to };
  return byDay;
}

/** Call before rendering a view, with the first and last day shown. */
export function prepareRange(first, last) {
  indexRange(addDays(first, -1), addDays(last, 2));
}

export function eventsOn(d) {
  const { from, to } = rangeCache;
  if (!from || d < from || d >= to || !rangeCache.key.endsWith(calKey())) {
    // Outside what the view prepared (or calendars changed): index that month.
    prepareRange(day(d.getFullYear(), d.getMonth(), 1), day(d.getFullYear(), d.getMonth() + 1, 1));
  }
  return rangeCache.byDay.get(toKey(d)) || [];
}

const calKey = () => state.data.calendars.map((c) => `${c.id}${c.show}${c.color}`).join();

const pad = (n) => String(n).padStart(2, '0');
export function eventTime(ev) {
  if (ev.allDay || ev.continued) return '';
  return `${pad(ev.start.getHours())}:${pad(ev.start.getMinutes())}`;
}

// --- Dialog -----------------------------------------------------------------------

export function openCalendars(openDialog) {
  const body = h('div', { class: 'calendars' });
  const url = h('input', { type: 'url', placeholder: 'https://… eller webcal://…', spellcheck: 'false' });

  const add = async () => {
    const u = normalizeCalendarUrl(url.value);
    if (!/^https?:\/\/\S+$/i.test(u)) {
      url.focus();
      return toast('Lim inn en adresse som starter med https:// eller webcal://', 'error');
    }
    const cal = { id: newId().replace(/[^a-z0-9]/g, ''), name: 'Ny kalender', url: u, color: nextColor(), show: true, lastSync: '', error: '' };
    state.data.calendars.push(cal);
    url.value = '';
    render();
    await syncCalendar(cal);
    if (cal.error) toast(`Kunne ikke hente kalenderen: ${cal.error}`, 'error');
    else toast(`${cal.name} er lagt til.`);
    render();
  };
  url.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), add()));

  const importFile = async () => {
    try {
      const file = await api.calImport();
      if (!file) return;
      const cal = { id: newId().replace(/[^a-z0-9]/g, ''), name: file.name.replace(/\.ics$/i, ''), url: '', color: nextColor(), show: true, lastSync: new Date().toISOString(), error: '' };
      await api.calStore(cal.id, file.text);
      const ics = store(cal, file.text);
      if (ics.name) cal.name = ics.name;
      state.data.calendars.push(cal);
      commit();
      toast(`${cal.name}: ${ics.events.length} hendelser importert.`);
      render();
    } catch (err) {
      toast(`Kunne ikke importere: ${err.message}`, 'error');
    }
  };

  function render() {
    const list = state.data.calendars;
    clear(body,
      list.length
        ? h('ul', { class: 'cal-list' }, list.map((cal) => h('li', null,
            h('input', { type: 'color', value: cal.color, 'aria-label': `Farge for ${cal.name}`, onchange: (e) => { cal.color = e.target.value; invalidate(); commit(); } }),
            h('div', { class: 'cal-info' },
              h('input', { type: 'text', class: 'cal-name', value: cal.name, maxlength: 60, 'aria-label': 'Navn', onchange: (e) => { cal.name = e.target.value.trim() || cal.name; commit(); } }),
              h('small', { class: cal.error ? 'error' : 'muted' },
                cal.error ? `Feil: ${cal.error}`
                  : cal.url ? `Abonnement, oppdatert ${cal.lastSync ? formatShort(new Date(cal.lastSync)) + ' ' + new Date(cal.lastSync).toTimeString().slice(0, 5) : 'aldri'}`
                    : `Importert fil, ${(parsed.get(cal.id) || []).length} hendelser`)),
            h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: cal.show, onchange: (e) => { cal.show = e.target.checked; invalidate(); commit(); } }), 'Vis'),
            cal.url ? h('button', { type: 'button', class: 'btn', onclick: async () => { await syncCalendar(cal); render(); } }, 'Oppdater') : null,
            iconButton(icons.trash, `Fjern ${cal.name}`, async () => {
              state.data.calendars = state.data.calendars.filter((c) => c.id !== cal.id);
              parsed.delete(cal.id);
              invalidate();
              await api.calRemove(cal.id).catch(() => {});
              commit();
              render();
            }),
          )))
        : null,
      h('h3', null, 'Abonner på en kalender'),
      h('div', { class: 'search-row' }, url, h('button', { type: 'button', class: 'btn primary', onclick: add }, 'Legg til')),
      h('details', { class: 'howto' },
        h('summary', null, 'Hvor finner jeg adressen?'),
        h('dl', null,
          h('dt', null, 'Google Kalender'), h('dd', null, 'Innstillinger → velg kalenderen → Integrer kalender → «Hemmelig adresse i iCal-format».'),
          h('dt', null, 'Outlook / Microsoft 365'), h('dd', null, 'Innstillinger → Kalender → Delte kalendere → Publiser en kalender → kopier ICS-lenken.'),
          h('dt', null, 'iCloud'), h('dd', null, 'Kalender-appen → del-knappen ved kalenderen → Offentlig kalender → kopier webcal-lenken.'),
          h('dt', null, 'Proton, Nextcloud, Fastmail'), h('dd', null, 'Del eller eksporter kalenderen som lenke (ICS/iCal) og lim den inn her.'))),
      h('h3', null, 'Eller importer en fil'),
      h('div', { class: 'row-actions' }, h('button', { type: 'button', class: 'btn', onclick: importFile }, 'Importer .ics-fil …')),
      h('p', { class: 'muted small' }, 'Abonnementer oppdateres hver halvtime mens Skiftplan er åpen. Kalenderne vises bare her og endres aldri.'),
    );
  }

  render();
  openDialog({ title: 'Kalendere', wide: true, body, actions: [h('span', { class: 'grow' }), h('button', { type: 'button', class: 'btn primary', onclick: () => document.getElementById('dlg').close() }, 'Ferdig')] });
}

function nextColor() {
  const used = new Set(state.data.calendars.map((c) => c.color));
  return COLORS.find((c) => !used.has(c)) || COLORS[state.data.calendars.length % COLORS.length];
}
