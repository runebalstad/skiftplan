// Minimal iCalendar (RFC 5545) reader: events, all-day events, time zones,
// recurrence rules (RRULE/EXDATE/RECURRENCE-ID). Enough for Google, Outlook,
// iCloud, Proton and Nextcloud calendar feeds.

// Outlook/Exchange use Windows zone names; map the common ones to IANA.
const WINDOWS_ZONES = {
  'W. Europe Standard Time': 'Europe/Oslo',
  'Romance Standard Time': 'Europe/Paris',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'FLE Standard Time': 'Europe/Helsinki',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'Russian Standard Time': 'Europe/Moscow',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles',
  'UTC': 'UTC',
  'Coordinated Universal Time': 'UTC',
};

function unfold(text) {
  return String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function unescapeText(v) {
  return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

/** "DTSTART;TZID=Europe/Oslo:20261224T180000" -> {name, params, value} */
function parseLine(line) {
  let i = 0;
  let inQuote = false;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuote = !inQuote;
    else if (c === ':' && !inQuote) break;
  }
  const head = line.slice(0, i);
  const value = line.slice(i + 1);
  const [name, ...rawParams] = head.split(';');
  const params = {};
  for (const p of rawParams) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value };
}

/** Offset in minutes of a time zone at a UTC instant. */
function zoneOffset(tz, utcMs) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return (asUtc - utcMs) / 60000;
}

function resolveZone(tzid) {
  if (!tzid) return null;
  const name = WINDOWS_ZONES[tzid] || tzid.replace(/^\/[^/]*\//, ''); // strip "/mozilla.org/20050126_1/" prefixes
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return name;
  } catch {
    return null;
  }
}

/** Wall-clock time in a zone -> Date. */
function fromZone(y, mo, d, h, mi, s, tz) {
  const guess = Date.UTC(y, mo, d, h, mi, s);
  let off = zoneOffset(tz, guess);
  let t = guess - off * 60000;
  const off2 = zoneOffset(tz, t);
  if (off2 !== off) t = guess - off2 * 60000;
  return new Date(t);
}

/** Parses DATE or DATE-TIME. Returns {date: Date, allDay}. */
export function parseDate(value, params = {}) {
  const v = value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
  if (!m) return null;
  const [, Y, M, D, h, mi, s, z] = m;
  const y = +Y;
  const mo = +M - 1;
  const d = +D;
  if (params.VALUE === 'DATE' || h === undefined) return { date: new Date(y, mo, d, 0, 0, 0), allDay: true };
  if (z) return { date: new Date(Date.UTC(y, mo, d, +h, +mi, +(s || 0))), allDay: false };
  const tz = resolveZone(params.TZID);
  if (tz) return { date: fromZone(y, mo, d, +h, +mi, +(s || 0), tz), allDay: false };
  return { date: new Date(y, mo, d, +h, +mi, +(s || 0)), allDay: false }; // floating time
}

function parseDuration(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return 0;
  const [, sign, w, d, h, mi, s] = m;
  const ms = ((+w || 0) * 7 * 86400 + (+d || 0) * 86400 + (+h || 0) * 3600 + (+mi || 0) * 60 + (+s || 0)) * 1000;
  return sign === '-' ? -ms : ms;
}

function parseRule(v) {
  const r = {};
  for (const part of v.split(';')) {
    const [k, val] = part.split('=');
    if (k && val !== undefined) r[k.toUpperCase()] = val;
  }
  return r;
}

/** Parses an .ics text into {name, events[]}. Unknown parts are ignored. */
export function parseICS(text) {
  const lines = unfold(text);
  const events = [];
  let name = '';
  let cur = null;
  let depth = 0; // nesting inside VEVENT (VALARM etc.)
  for (const line of lines) {
    if (!line) continue;
    const { name: key, params, value } = parseLine(line);
    if (key === 'BEGIN') {
      if (value.toUpperCase() === 'VEVENT' && !cur) {
        cur = { exdates: [] };
        depth = 0;
      } else if (cur) depth++;
      continue;
    }
    if (key === 'END') {
      if (cur && depth > 0) depth--;
      else if (cur && value.toUpperCase() === 'VEVENT') {
        if (cur.start) events.push(cur);
        cur = null;
      }
      continue;
    }
    if (!cur) {
      if (key === 'X-WR-CALNAME') name = unescapeText(value);
      continue;
    }
    if (depth > 0) continue;
    switch (key) {
      case 'UID': cur.uid = value; break;
      case 'SUMMARY': cur.title = unescapeText(value); break;
      case 'LOCATION': cur.location = unescapeText(value); break;
      case 'STATUS': cur.status = value.toUpperCase(); break;
      case 'DTSTART': {
        const p = parseDate(value, params);
        if (p) { cur.start = p.date; cur.allDay = p.allDay; }
        break;
      }
      case 'DTEND': {
        const p = parseDate(value, params);
        if (p) cur.end = p.date;
        break;
      }
      case 'DURATION': cur.duration = parseDuration(value); break;
      case 'RRULE': cur.rrule = parseRule(value); break;
      case 'EXDATE':
        for (const v of value.split(',')) {
          const p = parseDate(v, params);
          if (p) cur.exdates.push(p.date.getTime());
        }
        break;
      case 'RECURRENCE-ID': {
        const p = parseDate(value, params);
        if (p) cur.recurrenceId = p.date.getTime();
        break;
      }
      default:
    }
  }
  for (const e of events) {
    if (!e.end) {
      e.end = e.duration
        ? new Date(e.start.getTime() + e.duration)
        : e.allDay ? new Date(e.start.getFullYear(), e.start.getMonth(), e.start.getDate() + 1) : e.start;
    }
    e.title = e.title || '(uten tittel)';
  }
  return { name, events: events.filter((e) => e.status !== 'CANCELLED' || e.recurrenceId) };
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function untilOf(rule, allDay) {
  if (!rule.UNTIL) return Infinity;
  const p = parseDate(rule.UNTIL);
  if (!p) return Infinity;
  // An all-day UNTIL includes that whole day.
  return p.allDay || allDay ? p.date.getTime() + 86400000 - 1 : p.date.getTime();
}

function withTime(base, y, m, d) {
  return new Date(y, m, d, base.getHours(), base.getMinutes(), base.getSeconds());
}

/** Candidate days of a period, filtered by BYxxx rules. */
function expandPeriod(rule, start, periodStart) {
  const freq = rule.FREQ;
  const byDay = rule.BYDAY ? rule.BYDAY.split(',') : null;
  const byMonthDay = rule.BYMONTHDAY ? rule.BYMONTHDAY.split(',').map(Number) : null;
  const byMonth = rule.BYMONTH ? rule.BYMONTH.split(',').map((n) => +n - 1) : null;
  const out = [];

  if (freq === 'DAILY') {
    const d = periodStart;
    if ((!byMonth || byMonth.includes(d.getMonth())) && (!byDay || byDay.some((x) => x.slice(-2) === DAYS[d.getDay()]))) out.push(d);
    return out;
  }
  if (freq === 'WEEKLY') {
    if (!byDay) return [periodStart];
    // periodStart is the week start (same weekday as DTSTART's week, Monday-based).
    for (let i = 0; i < 7; i++) {
      const d = withTime(start, periodStart.getFullYear(), periodStart.getMonth(), periodStart.getDate() + i);
      if (byDay.includes(DAYS[d.getDay()])) out.push(d);
    }
    return out;
  }
  const months = freq === 'YEARLY' ? (byMonth || [start.getMonth()]).map((m) => [periodStart.getFullYear(), m]) : [[periodStart.getFullYear(), periodStart.getMonth()]];
  for (const [y, m] of months) {
    if (freq === 'MONTHLY' && byMonth && !byMonth.includes(m)) continue;
    const dim = new Date(y, m + 1, 0).getDate();
    if (byDay) {
      for (const spec of byDay) {
        const mm = /^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(spec);
        if (!mm) continue;
        const wd = DAYS.indexOf(mm[2]);
        const hits = [];
        for (let d = 1; d <= dim; d++) if (new Date(y, m, d).getDay() === wd) hits.push(d);
        const n = mm[1] ? +mm[1] : 0;
        const pick = n === 0 ? hits : [n > 0 ? hits[n - 1] : hits[hits.length + n]].filter(Boolean);
        for (const d of pick) if (!byMonthDay || byMonthDay.includes(d)) out.push(withTime(start, y, m, d));
      }
    } else {
      const days = byMonthDay || [freq === 'YEARLY' && !byMonth ? start.getDate() : start.getDate()];
      for (const bd of days) {
        const d = bd > 0 ? bd : dim + bd + 1;
        if (d >= 1 && d <= dim) out.push(withTime(start, y, m, d));
      }
    }
  }
  return out.sort((a, b) => a - b);
}

/** Start times of a recurring event that overlap [from, to). */
function occurrences(ev, from, to) {
  const rule = ev.rrule;
  const len = ev.end - ev.start;
  if (!rule || !rule.FREQ) return ev.start < to && ev.end > from ? [ev.start] : [];
  const interval = Math.max(1, +rule.INTERVAL || 1);
  const count = rule.COUNT ? +rule.COUNT : Infinity;
  const until = untilOf(rule, ev.allDay);
  const ex = new Set(ev.exdates);
  const out = [];
  let n = 0;
  const s = ev.start;
  const weekStart = new Date(s.getFullYear(), s.getMonth(), s.getDate() - ((s.getDay() + 6) % 7), s.getHours(), s.getMinutes(), s.getSeconds());

  for (let i = 0; i < 20000; i++) {
    let periodStart;
    if (rule.FREQ === 'DAILY') periodStart = withTime(s, s.getFullYear(), s.getMonth(), s.getDate() + i * interval);
    else if (rule.FREQ === 'WEEKLY') periodStart = rule.BYDAY ? withTime(s, weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i * 7 * interval) : withTime(s, s.getFullYear(), s.getMonth(), s.getDate() + i * 7 * interval);
    else if (rule.FREQ === 'MONTHLY') periodStart = new Date(s.getFullYear(), s.getMonth() + i * interval, 1);
    else if (rule.FREQ === 'YEARLY') periodStart = new Date(s.getFullYear() + i * interval, 0, 1);
    else return ev.start < to && ev.end > from ? [ev.start] : [];
    if (periodStart.getTime() > until || periodStart >= to) break;

    for (const d of expandPeriod(rule, s, periodStart)) {
      if (d < s) continue;
      if (d.getTime() > until || n >= count) return out;
      n++;
      if (ex.has(d.getTime())) continue;
      if (d < to && d.getTime() + len > from.getTime()) out.push(d);
    }
    if (n >= count) break;
  }
  return out;
}

/**
 * All event occurrences that overlap [from, to), sorted.
 * Each: {title, location, start, end, allDay, uid}
 */
export function eventsBetween(events, from, to) {
  const overrides = new Map();
  for (const e of events) if (e.recurrenceId != null) overrides.set(`${e.uid}|${e.recurrenceId}`, e);
  const out = [];
  for (const e of events) {
    if (e.recurrenceId != null) {
      if (e.status !== 'CANCELLED' && e.start < to && e.end > from) out.push({ ...e });
      continue;
    }
    const len = e.end - e.start;
    for (const start of occurrences(e, from, to)) {
      if (overrides.has(`${e.uid}|${start.getTime()}`)) continue;
      out.push({ ...e, start, end: new Date(start.getTime() + len) });
    }
  }
  return out.sort((a, b) => (b.allDay - a.allDay) || a.start - b.start);
}

/** webcal:// is just https:// for calendar apps. */
export function normalizeCalendarUrl(url) {
  const u = String(url || '').trim();
  if (/^webcals?:\/\//i.test(u)) return u.replace(/^webcals?:\/\//i, 'https://');
  return u;
}
