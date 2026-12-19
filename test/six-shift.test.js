import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultData, normalize } from '../src/lib/store.js';
import { shiftFor, teamsWorkingAt, shiftTimes } from '../src/lib/shifts.js';
import { upcomingReminders } from '../src/lib/reminders.js';
import { schoolDay } from '../src/lib/school.js';
import { fromKey, day } from '../src/lib/dates.js';

const plan = JSON.parse(readFileSync(new URL('./fixtures/six-shift-2027.json', import.meta.url), 'utf8')).days;
const cfg = defaultData();

test('default rotation matches every day of the 2027 PDF for all six teams', () => {
  let cells = 0;
  for (const [key, row] of Object.entries(plan)) {
    const got = 'ABCDEF'.split('').map((t) => shiftFor(cfg, t, fromKey(key))?.code || '-').join('');
    assert.equal(got, row, key);
    cells += 6;
  }
  assert.equal(cells, 365 * 6);
});

test('weekdays have F, E and N; weekends only F and N as 12-hour shifts', () => {
  const sat = fromKey('2027-01-02');
  const codes = 'ABCDEF'.split('').map((t) => shiftFor(cfg, t, sat)?.code).filter(Boolean).sort();
  assert.deepEqual(codes, ['F', 'N']);
  const n = cfg.shifts.find((s) => s.code === 'N');
  assert.deepEqual(shiftTimes(n, sat), { start: '18:00', end: '06:00' });
  assert.deepEqual(shiftTimes(n, fromKey('2027-01-04')), { start: '22:00', end: '06:00' });
  // Saturday 19:00: the team on night (E-skift on 2 Jan) is at work.
  assert.deepEqual(teamsWorkingAt(cfg, new Date(2027, 0, 2, 19, 0)).map((w) => w.team.id + w.shift.code), ['EN']);
  // Monday 05:00: still Sunday's night shift.
  assert.deepEqual(teamsWorkingAt(cfg, new Date(2027, 0, 4, 5, 0)).map((w) => w.shift.code), ['N']);
});

test('reminders use weekend start times', () => {
  const list = upcomingReminders(cfg, { teamId: 'E', from: new Date(2027, 0, 1, 12, 0), days: 3 });
  // E-skift: night Fri 1 (22:00), Sat 2 and Sun 3 (18:00).
  assert.deepEqual(list.slice(0, 3).map((r) => [r.at.getDate(), r.at.getHours()]), [[1, 21], [2, 17], [3, 17]]);
});

test('school calendar is separate from the rotation', () => {
  assert.equal(schoolDay(day(2027, 1, 17)).name, 'Vinterferie');
  assert.equal(schoolDay(day(2027, 9, 11)).kind, 'school-free');
  assert.equal(schoolDay(day(2027, 7, 19)).name, 'Skolestart');
  assert.equal(schoolDay(day(2027, 4, 3)), null);
});

test('an untouched old five-team example is upgraded, a confirmed setup is kept', () => {
  const old = { configured: false, teams: ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, pattern: 'FFEENN----', anchor: '2026-01-05' })), friends: [{ name: 'Kari', team: 'B' }] };
  const up = normalize(old);
  assert.equal(up.teams.length, 6);
  assert.equal(up.friends[0].name, 'Kari');
  assert.equal(normalize({ ...old, configured: true }).teams.length, 5);
});

test('shift colours follow the icon; earlier defaults are updated, own colours kept', () => {
  assert.deepEqual(defaultData().shifts.map((s) => s.color), ['#e9e624', '#283989', '#d31b10']);
  const n = normalize({ configured: true, shifts: [{ code: 'F', color: '#e3be3b' }, { code: 'E', color: '#123456' }] });
  assert.deepEqual(n.shifts.map((s) => s.color), ['#e9e624', '#123456']);
  assert.equal(normalize({}).settings.appIcon, 'clear');
});
