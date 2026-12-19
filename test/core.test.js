import { test } from 'node:test';
import assert from 'node:assert/strict';
import { day, addDays, toKey, isoWeek, dayOfYear, diffDays } from '../src/lib/dates.js';
import { shiftFor, teamsWorkingAt, dayRoster, unknownCodes } from '../src/lib/shifts.js';
import { easter, isRedDay, specialDaysOn } from '../src/lib/holidays.js';
import { defaultData, normalize } from '../src/lib/store.js';
import { namesFor } from '../src/lib/namedays.js';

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

test('date helpers', () => {
  assert.equal(diffDays(day(2026, 2, 28), day(2026, 2, 30)), 2); // across DST change
  assert.equal(isoWeek(day(2026, 11, 19)), 51);
  assert.equal(isoWeek(day(2027, 0, 1)), 53);
  assert.equal(dayOfYear(day(2008, 5, 9)), 161);
  assert.equal(toKey(addDays(day(2026, 11, 31), 1)), '2027-01-01');
});

test('example rotation covers every shift exactly once per day', () => {
  const cfg = exampleConfig();
  for (let i = -400; i < 400; i++) {
    const d = addDays(day(2026, 0, 1), i);
    const codes = dayRoster(cfg, d).map((r) => r.shift?.code).filter(Boolean).sort();
    assert.deepEqual(codes, ['E', 'F', 'N'], toKey(d));
  }
});

test('rotation repeats before the anchor date', () => {
  const cfg = exampleConfig();
  const a = day(2026, 0, 5);
  assert.equal(shiftFor(cfg, 'A', a).code, 'F');
  assert.equal(shiftFor(cfg, 'A', addDays(a, -10)).code, 'F');
  assert.equal(shiftFor(cfg, 'A', addDays(a, -1)), null);
  assert.equal(shiftFor(cfg, 'A', addDays(a, 4)).code, 'N');
});

test('night shift still counts after midnight', () => {
  const cfg = exampleConfig();
  // Team A works nights on 2026-01-09 and 2026-01-10 (positions 4 and 5).
  const after = new Date(2026, 0, 11, 3, 0);
  const working = teamsWorkingAt(cfg, after);
  assert.ok(working.some((w) => w.team.id === 'A' && w.shift.code === 'N'));
  const morning = new Date(2026, 0, 11, 7, 0);
  assert.ok(!teamsWorkingAt(cfg, morning).some((w) => w.team.id === 'A'));
  assert.equal(teamsWorkingAt(cfg, new Date(2026, 0, 11, 15, 0)).length, 1);
});

test('unknown pattern codes are reported', () => {
  assert.deepEqual(unknownCodes(exampleConfig(), 'FFX--N'), ['X']);
});

test('easter and Norwegian red days', () => {
  assert.equal(toKey(easter(2008)), '2008-03-23');
  assert.equal(toKey(easter(2026)), '2026-04-05');
  assert.equal(toKey(easter(2027)), '2027-03-28');
  assert.ok(isRedDay(day(2026, 4, 17)));
  assert.ok(isRedDay(day(2026, 4, 14))); // Kristi himmelfart 2026
  assert.ok(isRedDay(day(2026, 11, 20))); // a Sunday
  assert.ok(!isRedDay(day(2026, 11, 24))); // Julaften is not a public holiday
  assert.ok(specialDaysOn(day(2026, 10, 29)).some((x) => x.name === '1. søndag i advent'));
  assert.ok(specialDaysOn(day(2026, 1, 8)).some((x) => x.name === 'Morsdag'));
});

test('name days', () => {
  assert.deepEqual(namesFor(day(2026, 0, 2)), ['Dagfinn', 'Dagfrid']);
});

test('normalize survives junk and keeps valid entries', () => {
  assert.equal(normalize(null).teams.length, 6);
  const n = normalize({
    shifts: [{ code: 'd', name: 'Dag', color: 'red', start: '7:00', end: '15:30' }],
    teams: [{ id: 'X', pattern: 'd d - -', anchor: '2026-02-30' }],
    myTeam: 'nope',
    friends: [{ name: 'Kari', team: 'X' }, { team: 'X' }],
    countdowns: [{ name: 'Ferie', date: '2027-07-01', repeat: 1 }, { name: 'Bad', date: 'x' }],
    notes: { '2026-12-24': 'Julaften', bad: 'x', '2026-12-25': '  ' },
    settings: { location: { lat: 999, lon: 0 } },
  });
  assert.deepEqual(n.shifts[0], { code: 'D', name: 'Dag', color: '#888888', start: '00:00', end: '15:30', weekendStart: '', weekendEnd: '' });
  assert.equal(n.teams[0].pattern, 'DD--');
  assert.equal(n.myTeam, 'X');
  assert.equal(n.friends.length, 1);
  assert.equal(n.countdowns.length, 1);
  assert.deepEqual(Object.keys(n.notes), ['2026-12-24']);
  assert.equal(n.settings.location, null);
});
