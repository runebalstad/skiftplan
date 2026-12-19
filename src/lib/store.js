import { addDays, toKey, day, isValidKey } from './dates.js';
import { cleanPattern } from './shifts.js';

export const DATA_VERSION = 1;

/** Size steps for Ctrl+Plus/Minus and Oppsett → Utseende → Størrelse. */
export const ZOOM_STEPS = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

/**
 * 6-skift: one 84-day rotation shared by teams A–F,
 * each 14 days apart. Weekdays run three 8-hour shifts (F, E, N); weekends
 * only F and N, as 12-hour shifts. Checked day by day against the 2027 plan.
 */
export const SIX_SHIFT_PATTERN = '---FFF-NNN--EEE--EE-FFFF---------------------NNNN---FFF-NNN--EEE--EE-FFFF-------NNNN';
const SIX_SHIFT_OFFSETS = { A: 0, B: 28, C: 70, D: 42, E: 56, F: 14 };

export function sixShiftPlan() {
  const base = day(2027, 0, 1);
  return {
    shifts: [
      { code: 'F', name: 'Formiddag', color: '#e9e624', start: '06:00', end: '14:00', weekendStart: '06:00', weekendEnd: '18:00' },
      { code: 'E', name: 'Ettermiddag', color: '#283989', start: '14:00', end: '22:00', weekendStart: '', weekendEnd: '' },
      { code: 'N', name: 'Natt', color: '#d31b10', start: '22:00', end: '06:00', weekendStart: '18:00', weekendEnd: '06:00' },
    ],
    teams: Object.entries(SIX_SHIFT_OFFSETS).map(([id, offset]) => ({
      id,
      name: `${id}-skift`,
      pattern: SIX_SHIFT_PATTERN,
      anchor: toKey(addDays(base, -offset)),
    })),
  };
}

/**
 * 5-skift: a ten-day rotation (two days on each shift, four off) with the five
 * teams two days apart, so every shift is covered every day.
 */
export const FIVE_SHIFT_PATTERN = 'FFEENN----';

export function fiveShiftPlan() {
  const base = day(2026, 0, 5);
  return {
    shifts: [
      { code: 'F', name: 'Formiddag', color: '#e9e624', start: '06:00', end: '14:00', weekendStart: '', weekendEnd: '' },
      { code: 'E', name: 'Ettermiddag', color: '#283989', start: '14:00', end: '22:00', weekendStart: '', weekendEnd: '' },
      { code: 'N', name: 'Natt', color: '#d31b10', start: '22:00', end: '06:00', weekendStart: '', weekendEnd: '' },
    ],
    teams: ['A', 'B', 'C', 'D', 'E'].map((id, i) => ({
      id,
      name: `${id}-skift`,
      pattern: FIVE_SHIFT_PATTERN,
      anchor: toKey(addDays(base, -2 * i)),
    })),
  };
}

/** Ready-made rotations offered under Oppsett → Lag og rotasjon. */
export const PRESETS = [
  { id: 'six', name: 'Skiftplan (6-skift)', build: () => sixShiftPlan() },
  { id: 'five', name: '5-skift', build: () => fiveShiftPlan() },
];

export function defaultData() {
  const { shifts, teams } = sixShiftPlan();
  return {
    version: DATA_VERSION,
    configured: false,
    shifts,
    teams,
    myTeam: 'A',
    friends: [],
    countdowns: [],
    notes: {},
    calendars: [],
    settings: {
      view: 'month',
      showObservances: true,
      showNamedays: true,
      showRoster: true,
      showSchool: false,
      theme: 'skiftplan',
      appIcon: 'clear',
      hideLeft: false,
      hideRight: false,
      zoom: 1,
      location: null,
      reminders: true,
      remindMinutes: 60,
      background: false,
      autostart: false,
    },
  };
}

const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const color = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
const time = (v, fallback) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback);
let idCounter = 0;
export const newId = () => `${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Validates data loaded from disk or an import file and fills gaps with
 * defaults, so a damaged or older file never crashes the app.
 */
export function normalize(raw) {
  const def = defaultData();
  if (!raw || typeof raw !== 'object') return def;
  // Data saved before the 6-shift plan became standard still holds the old,
  // never-confirmed five-team example: replace it with the real plan.
  if (!raw.configured && Array.isArray(raw.teams) && raw.teams.length === 5 && raw.teams.every((t) => t && t.pattern === FIVE_SHIFT_PATTERN)) {
    raw = { ...raw, teams: def.teams, shifts: def.shifts, myTeam: 'A' };
  }

  // Shifts still in the earlier default colours follow the new icon colours.
  const ICON_COLORS = { '#e3be3b': '#e9e624', '#3f63bf': '#283989', '#5e4e9e': '#d31b10' };
  const shifts = Array.isArray(raw.shifts)
    ? raw.shifts
        .filter((s) => s && /^[A-Z0-9]$/i.test(s.code) && s.code !== '-')
        .map((s) => ({
          code: s.code.toUpperCase(),
          name: str(s.name, 40) || s.code.toUpperCase(),
          color: ICON_COLORS[String(s.color).toLowerCase()] || color(s.color, '#888888'),
          start: time(s.start, '00:00'),
          end: time(s.end, '00:00'),
          weekendStart: time(s.weekendStart, ''),
          weekendEnd: time(s.weekendEnd, ''),
        }))
    : def.shifts;

  const teams = Array.isArray(raw.teams)
    ? raw.teams
        .filter((t) => t && typeof t.id === 'string' && t.id)
        .map((t) => ({
          id: str(t.id, 20),
          name: str(t.name, 40) || t.id,
          pattern: cleanPattern(str(t.pattern, 400)),
          anchor: isValidKey(t.anchor) ? t.anchor : def.teams[0].anchor,
        }))
    : def.teams;

  const friends = Array.isArray(raw.friends)
    ? raw.friends
        .filter((f) => f && str(f.name))
        .map((f) => ({ id: str(f.id, 40) || newId(), name: str(f.name, 60), team: str(f.team, 20) }))
    : [];

  const countdowns = Array.isArray(raw.countdowns)
    ? raw.countdowns
        .filter((c) => c && str(c.name) && isValidKey(c.date))
        .map((c) => ({ id: str(c.id, 40) || newId(), name: str(c.name, 80), date: c.date, repeat: !!c.repeat, show: c.show !== false }))
    : [];

  const notes = {};
  if (raw.notes && typeof raw.notes === 'object') {
    for (const [k, v] of Object.entries(raw.notes)) {
      if (isValidKey(k) && typeof v === 'string' && v.trim()) notes[k] = v.slice(0, 2000);
    }
  }

  const calendars = Array.isArray(raw.calendars)
    ? raw.calendars
        .filter((c) => c && /^[a-z0-9]{4,40}$/.test(c.id))
        .map((c) => ({
          id: c.id,
          name: str(c.name, 60) || 'Kalender',
          url: /^https?:\/\//i.test(c.url) ? str(c.url, 2000) : '',
          color: color(c.color, '#2E8B57'),
          show: c.show !== false,
          lastSync: str(c.lastSync, 40),
          error: str(c.error, 300),
        }))
    : [];

  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const loc = s.location;
  const location =
    loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon) && Math.abs(loc.lat) <= 90 && Math.abs(loc.lon) <= 180
      ? { name: str(loc.name, 120), lat: loc.lat, lon: loc.lon }
      : null;

  return {
    version: DATA_VERSION,
    configured: !!raw.configured,
    shifts: shifts.length ? shifts : def.shifts,
    teams: teams.length ? teams : def.teams,
    myTeam: teams.some((t) => t.id === raw.myTeam) ? raw.myTeam : (teams[0] || def.teams[0]).id,
    friends,
    countdowns,
    notes,
    calendars,
    settings: {
      view: s.view === 'year' ? 'year' : 'month',
      showObservances: s.showObservances !== false,
      showNamedays: s.showNamedays !== false,
      showRoster: s.showRoster !== false,
      showSchool: !!s.showSchool,
      appIcon: s.appIcon === 'white' ? 'white' : 'clear',
      hideLeft: !!s.hideLeft,
      hideRight: !!s.hideRight,
      zoom: ZOOM_STEPS.includes(s.zoom) ? s.zoom : 1,
      theme: /^(skiftplan|skiftplan-natt|system|omarchy:[A-Za-z0-9._-]{1,60})$/.test(s.theme) ? s.theme : 'skiftplan',
      location,
      reminders: s.reminders !== false,
      remindMinutes: [10, 15, 30, 45, 60, 90, 120, 180].includes(s.remindMinutes) ? s.remindMinutes : 60,
      background: !!s.background,
      autostart: !!s.autostart,
    },
  };
}
