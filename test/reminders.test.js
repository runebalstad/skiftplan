import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultData } from '../src/lib/store.js';
import { upcomingReminders, reminderId } from '../src/lib/reminders.js';
import { shiftsToICS } from '../src/lib/shift-ics.js';
import { parseICS, eventsBetween } from '../src/lib/ical.js';
import { day, addDays, toKey } from '../src/lib/dates.js';

// The old five-team example: simple enough to reason about in tests.
function exampleConfig() {
  const cfg = defaultData();
  const base = day(2026, 0, 5);
  cfg.shifts = [
    { code: 'F', name: 'Formiddag', color: '#e3be3b', start: '06:00', end: '14:00', weekendStart: '', weekendEnd: '' },
    { code: 'E', name: 'Ettermiddag', color: '#3f63bf', start: '14:00', end: '22:00', weekendStart: '', weekendEnd: '' },
    { code: 'N', name: 'Natt', color: '#5e4e9e', start: '22:00', end: '06:00', weekendStart: '', weekendEnd: '' },
  ];
  cfg.teams = ['A', 'B', 'C', 'D', 'E'].map((id, i) => ({ id, name: `${id}-skift`, pattern: 'FFEENN----', anchor: toKey(addDays(base, -2 * i)) }));
  return cfg;
}

const cfg = exampleConfig(); // team A: FFEENN---- from 2026-01-05

test('reminders one hour before each shift, future only', () => {
  const list = upcomingReminders(cfg, { teamId: 'A', from: new Date(2026, 0, 5, 5, 30), days: 6 });
  // 05:30 on the 5th is past the 05:00 reminder for that day's 06:00 shift.
  assert.deepEqual(list.map((r) => [r.at.getDate(), r.at.getHours(), r.shift]), [[6, 5, 'F'], [7, 13, 'E'], [8, 13, 'E'], [9, 21, 'N'], [10, 21, 'N']]);
  assert.equal(list[0].title, 'Formiddag om én time');
  assert.match(list[0].body, /starter kl\. 06:00 tirsdag 6\.1\./);
  assert.equal(new Set(list.map((r) => r.id)).size, list.length);
  assert.notEqual(reminderId('A', day(2026, 0, 6)), reminderId('B', day(2026, 0, 6)));
  assert.ok(reminderId('Z', day(2099, 11, 31)) < 2 ** 31); // Android needs 32-bit ids
});

test('custom lead time and limit', () => {
  const list = upcomingReminders(cfg, { teamId: 'A', minutesBefore: 30, from: new Date(2026, 0, 1), days: 60, limit: 3 });
  assert.equal(list.length, 3);
  assert.equal(list[0].at.getHours() * 60 + list[0].at.getMinutes(), 5 * 60 + 30);
  assert.equal(list[0].title, 'Formiddag om 30 minutter');
});

test('shift export round-trips through the iCal reader with alarms', () => {
  const ics = shiftsToICS(cfg, { teamId: 'A', from: new Date(2026, 0, 1), months: 1 });
  assert.match(ics, /TRIGGER:-PT60M/);
  assert.ok(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  const events = eventsBetween(parseICS(ics).events, new Date(2026, 0, 1), new Date(2026, 1, 1));
  assert.equal(events.length, 18); // Jan 1–4 are off, then 6 of every 10 days
  const night = events.find((e) => e.title.startsWith('Natt'));
  assert.equal(night.start.getHours(), 22);
  assert.equal(night.end.getHours(), 6);
  assert.equal(night.end.getDate(), night.start.getDate() + 1);
});
