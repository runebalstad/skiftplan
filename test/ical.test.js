import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseICS, eventsBetween, parseDate, normalizeCalendarUrl } from '../src/lib/ical.js';

const wrap = (body) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Jobb\r\n${body}\r\nEND:VCALENDAR\r\n`;
const iso = (d) => d.toISOString();

test('parses timed, UTC, all-day and folded events', () => {
  const cal = parseICS(wrap([
    'BEGIN:VEVENT', 'UID:1', 'SUMMARY:Tannlege\\, kontroll', 'DTSTART;TZID=Europe/Oslo:20261222T100000', 'DTEND;TZID=Europe/Oslo:20261222T110000',
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'SUMMARY:alarm', 'END:VALARM', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:2', 'SUMMARY:Ferie med en veldig lang', ' tittel', 'DTSTART;VALUE=DATE:20270701', 'DTEND;VALUE=DATE:20270715', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:3', 'SUMMARY:Møte', 'DTSTART:20260615T080000Z', 'DURATION:PT1H30M', 'END:VEVENT',
  ].join('\r\n')));
  assert.equal(cal.name, 'Jobb');
  assert.equal(cal.events.length, 3);
  const [a, b, c] = cal.events;
  assert.equal(a.title, 'Tannlege, kontroll');
  assert.equal(iso(a.start), '2026-12-22T09:00:00.000Z'); // CET = UTC+1
  assert.equal(b.title, 'Ferie med en veldig langtittel');
  assert.ok(b.allDay);
  assert.equal(iso(c.end), '2026-06-15T09:30:00.000Z');
});

test('summer time and Outlook zone names', () => {
  assert.equal(iso(parseDate('20260710T120000', { TZID: 'W. Europe Standard Time' }).date), '2026-07-10T10:00:00.000Z');
  assert.equal(iso(parseDate('20260710T120000', { TZID: 'America/New_York' }).date), '2026-07-10T16:00:00.000Z');
});

test('weekly rule with BYDAY, COUNT and EXDATE', () => {
  const cal = parseICS(wrap([
    'BEGIN:VEVENT', 'UID:w', 'SUMMARY:Trening', 'DTSTART;TZID=Europe/Oslo:20261207T180000', 'DTEND;TZID=Europe/Oslo:20261207T193000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO,TH;COUNT=6', 'EXDATE;TZID=Europe/Oslo:20261210T180000', 'END:VEVENT',
  ].join('\r\n')));
  const list = eventsBetween(cal.events, new Date(2026, 11, 1), new Date(2027, 1, 1));
  assert.deepEqual(list.map((e) => e.start.getDate()), [7, 14, 17, 21, 24]); // 6 occurrences, 10th excluded
});

test('monthly last Friday, yearly birthday, UNTIL and overrides', () => {
  const cal = parseICS(wrap([
    'BEGIN:VEVENT', 'UID:m', 'SUMMARY:Lønning', 'DTSTART;VALUE=DATE:20260130', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20260430', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:y', 'SUMMARY:Bursdag', 'DTSTART;VALUE=DATE:19900317', 'RRULE:FREQ=YEARLY', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:d', 'SUMMARY:Daglig', 'DTSTART:20261201T070000Z', 'DTEND:20261201T071500Z', 'RRULE:FREQ=DAILY;INTERVAL=2', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:d', 'RECURRENCE-ID:20261205T070000Z', 'SUMMARY:Daglig (flyttet)', 'DTSTART:20261205T090000Z', 'DTEND:20261205T091500Z', 'END:VEVENT',
  ].join('\r\n')));
  const pay = eventsBetween(cal.events.filter((e) => e.uid === 'm'), new Date(2026, 0, 1), new Date(2027, 0, 1));
  assert.deepEqual(pay.map((e) => `${e.start.getMonth() + 1}-${e.start.getDate()}`), ['1-30', '2-27', '3-27', '4-24']);
  const bday = eventsBetween(cal.events.filter((e) => e.uid === 'y'), new Date(2027, 0, 1), new Date(2028, 0, 1));
  assert.equal(bday.length, 1);
  assert.equal(bday[0].start.getFullYear(), 2027);
  const daily = eventsBetween(cal.events.filter((e) => e.uid === 'd'), new Date(Date.UTC(2026, 11, 1)), new Date(Date.UTC(2026, 11, 8)));
  assert.deepEqual(daily.map((e) => `${e.start.getUTCDate()}:${e.start.getUTCHours()}:${e.title}`), ['1:7:Daglig', '3:7:Daglig', '5:9:Daglig (flyttet)', '7:7:Daglig']);
});

test('webcal URLs become https', () => {
  assert.equal(normalizeCalendarUrl('webcal://p01-caldav.icloud.com/x.ics'), 'https://p01-caldav.icloud.com/x.ics');
  assert.equal(normalizeCalendarUrl(' https://calendar.google.com/calendar/ical/a/basic.ics '), 'https://calendar.google.com/calendar/ical/a/basic.ics');
});
