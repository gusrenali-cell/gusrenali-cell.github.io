'use strict';

const assert = require('assert');
const logic = require('./logic.js');

function key(y, m, d) {
  return logic.localDateKey(new Date(y, m - 1, d));
}

function testLocalDateNeverUsesUtc() {
  const samples = [
    new Date('2026-12-12T02:00:00Z'),
    new Date('2026-12-12T00:30:00Z'),
    new Date('2026-12-11T12:00:00Z'),
    new Date(2026, 11, 12, 0, 5, 0),
    new Date(2026, 11, 12, 23, 55, 0)
  ];
  samples.forEach((date) => {
    const expected = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
    assert.strictEqual(logic.localDateKey(date), expected);
    const isoDay = date.toISOString().slice(0, 10);
    if (isoDay !== expected) {
      assert.notStrictEqual(logic.localDateKey(date), isoDay);
    }
  });
  assert.strictEqual(logic.localDateKey(new Date(2026, 11, 12, 0, 30)), '2026-12-12');
  assert.strictEqual(logic.localDateKey(new Date(2026, 11, 12, 23, 30)), '2026-12-12');
}

function testArgentinaShiftWhenRequested() {
  if (process.env.REQUIRE_ART_SHIFT !== '1') return;
  const date = new Date('2026-12-12T02:00:00Z');
  assert.strictEqual(logic.localDateKey(date), '2026-12-11');
  assert.strictEqual(date.toISOString().slice(0, 10), '2026-12-12');
}

function testKiritimatiShiftWhenRequested() {
  if (process.env.REQUIRE_KIR_SHIFT !== '1') return;
  const date = new Date('2026-12-11T12:00:00Z');
  assert.strictEqual(logic.localDateKey(date), '2026-12-12');
  assert.strictEqual(date.toISOString().slice(0, 10), '2026-12-11');
}

function testEmpty() {
  const today = new Date(2026, 11, 12);
  const stats = logic.summarize({}, today);
  assert.strictEqual(stats.streak, 0);
  assert.strictEqual(stats.best, 0);
  assert.strictEqual(stats.points, 0);
  assert.strictEqual(stats.level.current.name, 'Semilla');
  assert.strictEqual(stats.level.remaining, 40);
  assert.strictEqual(stats.todayDone, false);
}

function testSingleDayNoBonusAndIdempotent() {
  const today = new Date(2026, 11, 12);
  const once = logic.applyToday({}, '2026-12-12', ['agua', 'leer']);
  const twice = logic.applyToday(once, '2026-12-12', ['agua', 'leer']);
  assert.deepStrictEqual(once, twice);
  assert.strictEqual(logic.totalPoints(once, today), 20);
  assert.strictEqual(logic.totalPoints(twice, today), 20);
  assert.strictEqual(logic.currentStreak(twice, today), 1);
  assert.strictEqual(logic.pointsOn(twice, '2026-12-12', today), 20);
  assert.ok(!('2026-12-12' in {}));
  const original = { '2026-12-11': ['agua'] };
  logic.applyToday(original, '2026-12-12', ['leer']);
  assert.deepStrictEqual(original, { '2026-12-11': ['agua'] });
}

function testUpdateReplacesInsteadOfAdding() {
  const today = new Date(2026, 11, 12);
  const one = logic.applyToday({}, '2026-12-12', ['agua']);
  const three = logic.applyToday(one, '2026-12-12', ['agua', 'agua', 'leer', 'caminar']);
  assert.deepStrictEqual(three['2026-12-12'], ['agua', 'leer', 'caminar']);
  assert.strictEqual(logic.totalPoints(one, today), 10);
  assert.strictEqual(logic.totalPoints(three, today), 30);
  const cleared = logic.applyToday(three, '2026-12-12', []);
  assert.strictEqual(logic.totalPoints(cleared, today), 0);
  assert.strictEqual(logic.currentStreak(cleared, today), 0);
}

function testDuplicateIdsDoNotDouble() {
  const today = new Date(2026, 11, 12);
  assert.strictEqual(logic.totalPoints({ '2026-12-12': ['agua', 'agua'] }, today), 10);
}

function testStreakBonusAndGap() {
  const today = new Date(2026, 11, 12);
  const days = {
    '2026-12-10': ['agua'],
    '2026-12-11': ['agua', 'leer'],
    '2026-12-12': ['agua']
  };
  assert.strictEqual(logic.currentStreak(days, today), 3);
  assert.strictEqual(logic.bestStreak(days, today), 3);
  assert.strictEqual(logic.pointsOn(days, '2026-12-10', today), 10);
  assert.strictEqual(logic.pointsOn(days, '2026-12-11', today), 20 + 10);
  assert.strictEqual(logic.pointsOn(days, '2026-12-12', today), 10 + 15);
  assert.strictEqual(logic.totalPoints(days, today), 65);

  const gap = {
    '2026-12-09': ['agua'],
    '2026-12-11': ['agua'],
    '2026-12-12': ['agua']
  };
  assert.strictEqual(logic.currentStreak(gap, today), 2);
  assert.strictEqual(logic.bestStreak(gap, today), 2);
  assert.strictEqual(logic.pointsOn(gap, '2026-12-12', today), 10 + 10);
  assert.strictEqual(logic.pointsOn(gap, '2026-12-09', today), 10);
}

function testMissedDayResetsCurrentButKeepsBest() {
  const today = new Date(2026, 11, 13);
  const days = {
    '2026-12-08': ['agua'],
    '2026-12-09': ['agua'],
    '2026-12-10': ['agua'],
    '2026-12-13': ['agua']
  };
  assert.strictEqual(logic.currentStreak(days, today), 1);
  assert.strictEqual(logic.bestStreak(days, today), 3);

  const pending = { '2026-12-12': ['agua'] };
  assert.strictEqual(logic.currentStreak(pending, today), 1);
  assert.strictEqual(logic.currentStreak({ '2026-12-11': ['agua'] }, today), 0);
  assert.strictEqual(logic.bestStreak({ '2026-12-11': ['agua'] }, today), 1);
}

function testMonthAndYearBoundary() {
  const today = new Date(2027, 0, 1);
  const days = {
    '2026-11-30': ['agua'],
    '2026-12-01': ['agua'],
    '2026-12-31': ['leer'],
    '2027-01-01': ['leer']
  };
  assert.strictEqual(logic.currentStreak(days, today), 2);
  assert.strictEqual(logic.bestStreak(days, today), 2);
  assert.strictEqual(logic.shiftKey('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(logic.shiftKey('2026-12-01', -1), '2026-11-30');
}

function testFutureDaysIgnored() {
  const today = new Date(2026, 11, 12);
  const days = {
    '2026-12-12': ['agua'],
    '2026-12-13': ['agua', 'leer', 'caminar']
  };
  assert.strictEqual(logic.currentStreak(days, today), 1);
  assert.strictEqual(logic.totalPoints(days, today), 10);
  assert.strictEqual(logic.pointsOn(days, '2026-12-13', today), 0);
}

function testBonusCap() {
  const days = {};
  for (let day = 1; day <= 8; day++) days[key(2026, 12, day)] = ['agua'];
  const today = new Date(2026, 11, 8);
  assert.strictEqual(logic.currentStreak(days, today), 8);
  assert.strictEqual(logic.pointsOn(days, '2026-12-01', today), 10);
  assert.strictEqual(logic.pointsOn(days, '2026-12-02', today), 20);
  assert.strictEqual(logic.pointsOn(days, '2026-12-07', today), 10 + 35);
  assert.strictEqual(logic.pointsOn(days, '2026-12-08', today), 10 + 35);
}

function testLevels() {
  assert.strictEqual(logic.levelFor(0).current.name, 'Semilla');
  assert.strictEqual(logic.levelFor(39).current.name, 'Semilla');
  assert.strictEqual(logic.levelFor(39).remaining, 1);
  assert.strictEqual(logic.levelFor(40).current.name, 'Brote');
  assert.strictEqual(logic.levelFor(40).progress, 0);
  assert.strictEqual(logic.levelFor(100).current.name, 'Tallo');
  assert.strictEqual(logic.levelFor(200).current.name, 'Árbol');
  assert.strictEqual(logic.levelFor(399).current.name, 'Árbol');
  assert.strictEqual(logic.levelFor(400).current.name, 'Bosque');
  assert.strictEqual(logic.levelFor(400).next, null);
  assert.strictEqual(logic.levelFor(900).progress, 1);
  const mid = logic.levelFor(300);
  assert.strictEqual(mid.current.name, 'Árbol');
  assert.strictEqual(mid.remaining, 100);
  assert.strictEqual(mid.progress, 0.5);
}

function testInvalidDatesAndNormalize() {
  assert.strictEqual(logic.isValidKey('2026-02-31'), false);
  assert.strictEqual(logic.isValidKey('2026-12-12'), true);
  assert.strictEqual(logic.totalPoints({ '2026-02-31': ['agua'], 'nope': ['agua'] }, new Date(2026, 11, 12)), 0);
  const state = logic.normalizeState({
    habits: [
      { id: 'agua', name: '  Tomar   agua  ', emoji: '💧' },
      { id: 'agua', name: 'Otra' },
      { id: '', name: 'Vacío' },
      { id: 'x', name: '   ' },
      { name: 'sin id' }
    ],
    days: {
      '2026-12-12': ['agua', 'agua', 'leer'],
      '2026-02-31': ['agua'],
      '12-12-2026': ['agua']
    }
  });
  assert.strictEqual(state.habits.length, 1);
  assert.strictEqual(state.habits[0].name, 'Tomar agua');
  assert.deepStrictEqual(state.days['2026-12-12'], ['agua', 'leer']);
  assert.strictEqual(state.days['2026-02-31'], undefined);
  assert.deepStrictEqual(logic.normalizeState(null), logic.emptyState());
}

function testSecondSaveSamePointsViaSummarize() {
  const today = new Date(2026, 11, 12);
  const first = logic.applyToday({}, key(2026, 12, 12), ['agua', 'leer']);
  const second = logic.applyToday(first, key(2026, 12, 12), ['leer', 'agua']);
  assert.strictEqual(logic.summarize(first, today).points, logic.summarize(second, today).points);
  assert.strictEqual(logic.summarize(second, today).streak, 1);
}

function testYesterdayKeepsStreakUntilTodayEnds() {
  const today = new Date(2026, 11, 12, 23, 50);
  const days = { '2026-12-11': ['agua', 'leer'] };
  assert.strictEqual(logic.currentStreak(days, today), 1);
  assert.strictEqual(logic.localDateKey(today), '2026-12-12');
  const completed = logic.applyToday(days, '2026-12-12', ['agua']);
  assert.strictEqual(logic.currentStreak(completed, today), 2);
  assert.strictEqual(logic.pointsOn(completed, '2026-12-12', today), 20);
}

const tests = [
  testLocalDateNeverUsesUtc,
  testArgentinaShiftWhenRequested,
  testKiritimatiShiftWhenRequested,
  testEmpty,
  testSingleDayNoBonusAndIdempotent,
  testUpdateReplacesInsteadOfAdding,
  testDuplicateIdsDoNotDouble,
  testStreakBonusAndGap,
  testMissedDayResetsCurrentButKeepsBest,
  testMonthAndYearBoundary,
  testFutureDaysIgnored,
  testBonusCap,
  testLevels,
  testInvalidDatesAndNormalize,
  testSecondSaveSamePointsViaSummarize,
  testYesterdayKeepsStreakUntilTodayEnds
];

tests.forEach((fn) => fn());
console.log('ok ' + tests.length + ' tests tz=' + (process.env.TZ || 'default'));
