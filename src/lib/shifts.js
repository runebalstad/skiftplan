import { addDays, diffDays, fromKey, parseTime, day, weekdayIndex } from './dates.js';

/**
 * A rotation is a string with one character per day: a shift code (e.g. F, E, N)
 * or '-' for a day off. The team is at position 0 on its anchor date, and the
 * pattern repeats from there in both directions.
 */
export function cleanPattern(pattern) {
  return String(pattern || '').replace(/\s+/g, '').toUpperCase();
}

export function shiftCodeFor(team, date) {
  const pattern = cleanPattern(team.pattern);
  if (!pattern.length || !team.anchor) return null;
  const n = diffDays(fromKey(team.anchor), date);
  const len = pattern.length;
  const ch = pattern[((n % len) + len) % len];
  return ch === '-' ? null : ch;
}

export function shiftFor(config, teamId, date) {
  const team = config.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const code = shiftCodeFor(team, date);
  if (!code) return null;
  return config.shifts.find((s) => s.code === code) || null;
}

/** All teams with their shift on the date: [{team, shift|null}] */
export function dayRoster(config, date) {
  return config.teams.map((team) => ({ team, shift: shiftFor(config, team.id, date) }));
}

/** Start/end of a shift on a given day: weekend hours on Saturday and Sunday if set. */
export function shiftTimes(shift, date) {
  if (date && weekdayIndex(date) >= 5 && shift.weekendStart && shift.weekendEnd) {
    return { start: shift.weekendStart, end: shift.weekendEnd };
  }
  return { start: shift.start, end: shift.end };
}

/** A shift whose end is at or before its start runs past midnight. */
export function crossesMidnight(shift, date) {
  const t = shiftTimes(shift, date);
  return parseTime(t.end) <= parseTime(t.start);
}

/**
 * Teams working at a moment. Yesterday's shift is checked too, so a night
 * shift that started last evening still counts after midnight.
 */
export function teamsWorkingAt(config, when) {
  const d = day(when.getFullYear(), when.getMonth(), when.getDate());
  const minutes = when.getHours() * 60 + when.getMinutes();
  const out = [];
  for (const team of config.teams) {
    const cur = shiftFor(config, team.id, d);
    if (cur) {
      const t = shiftTimes(cur, d);
      const s = parseTime(t.start);
      const e = parseTime(t.end);
      if (minutes >= s && (crossesMidnight(cur, d) || minutes < e)) {
        out.push({ team, shift: cur });
        continue;
      }
    }
    const y = addDays(d, -1);
    const prev = shiftFor(config, team.id, y);
    if (prev && crossesMidnight(prev, y) && minutes < parseTime(shiftTimes(prev, y).end)) {
      out.push({ team, shift: prev });
    }
  }
  return out;
}

/** Characters in a pattern that are not '-' and not a defined shift code. */
export function unknownCodes(config, pattern) {
  const codes = new Set(config.shifts.map((s) => s.code));
  return [...new Set(cleanPattern(pattern).split(''))].filter((c) => c !== '-' && !codes.has(c));
}
