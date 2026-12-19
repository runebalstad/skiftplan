import { addDays, day, parseTime, WEEKDAYS, weekdayIndex, toKey } from './dates.js';
import { shiftFor, shiftTimes } from './shifts.js';

/** When a shift on a given day starts, as a Date. */
export function shiftStart(shift, date) {
  const m = parseTime(shiftTimes(shift, date).start);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(m / 60), m % 60);
}

/** Stable numeric id per team+day, so rescheduling replaces instead of duplicating. */
export function reminderId(teamId, date) {
  const t = String(teamId).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
  const n = Number(toKey(date).replace(/-/g, '')) - 20000000; // e.g. 261224
  return t * 1000000 + n;
}

const pad = (n) => String(n).padStart(2, '0');

/**
 * The next shift reminders for a team: one per shift, `minutesBefore` before it starts.
 * Only reminders in the future are returned, oldest first, at most `limit`.
 */
export function upcomingReminders(config, { teamId, minutesBefore = 60, from = new Date(), days = 21, limit = 40 } = {}) {
  const team = config.teams.find((t) => t.id === teamId);
  if (!team) return [];
  const out = [];
  const first = day(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = -1; i <= days && out.length < limit; i++) {
    const d = addDays(first, i);
    const shift = shiftFor(config, teamId, d);
    if (!shift) continue;
    const start = shiftStart(shift, d);
    const at = new Date(start.getTime() - minutesBefore * 60000);
    if (at <= from) continue;
    const when = minutesBefore >= 60 && minutesBefore % 60 === 0
      ? `${minutesBefore / 60 === 1 ? 'én time' : `${minutesBefore / 60} timer`}`
      : `${minutesBefore} minutter`;
    out.push({
      id: reminderId(teamId, d),
      at,
      start,
      title: `${shift.name} om ${when}`,
      body: `${team.name} starter kl. ${shiftTimes(shift, d).start} ${WEEKDAYS[weekdayIndex(d)]} ${d.getDate()}.${d.getMonth() + 1}. Slutter ${shiftTimes(shift, d).end}.`,
      shift: shift.code,
    });
  }
  return out;
}

export function formatClock(d) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
