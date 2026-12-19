// Exports a team's shifts as an iCalendar file with a reminder before each
// shift, for phones and calendar apps (Google, Apple, Outlook).
import { addDays, day, toKey } from './dates.js';
import { shiftFor, crossesMidnight, shiftTimes } from './shifts.js';
import { shiftStart } from './reminders.js';

const pad = (n) => String(n).padStart(2, '0');
const utc = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');

/** Folds lines longer than 75 octets as RFC 5545 requires. */
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = '';
  let len = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (len + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      len = 0;
    }
    cur += ch;
    len += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function shiftsToICS(config, { teamId, from, months = 12, minutesBefore = 60, now = new Date() }) {
  const team = config.teams.find((t) => t.id === teamId);
  if (!team) throw new Error('Ukjent lag');
  const start = day(from.getFullYear(), from.getMonth(), 1);
  const end = day(start.getFullYear(), start.getMonth() + months, 1);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Skiftplan//NO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(`Skiftplan ${team.name}`)}`,
  ];
  for (let d = start; d < end; d = addDays(d, 1)) {
    const shift = shiftFor(config, teamId, d);
    if (!shift) continue;
    const s = shiftStart(shift, d);
    const t = shiftTimes(shift, d);
    const endDay = crossesMidnight(shift, d) ? addDays(d, 1) : d;
    const [eh, em] = t.end.split(':').map(Number);
    const endAt = t.end === t.start ? new Date(s.getTime() + 24 * 3600000) : new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate(), eh, em);
    lines.push(
      'BEGIN:VEVENT',
      `UID:skiftplan-${team.id}-${toKey(d)}@skiftplan`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(s)}`,
      `DTEND:${utc(endAt)}`,
      `SUMMARY:${esc(`${shift.name} (${team.name})`)}`,
      'TRANSP:OPAQUE',
    );
    if (minutesBefore > 0) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${shift.name} starter kl. ${t.start}`)}`, `TRIGGER:-PT${minutesBefore}M`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
