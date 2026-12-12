'use strict';

const assert = require('assert');
const logic = require('./logic.js');

function money(salary, start, end, extras) {
  return logic.calculate({
    salary: String(salary),
    start: start,
    end: end,
    vacationDays: extras && extras.vacationDays != null ? String(extras.vacationDays) : '0',
    extras: extras && extras.extras != null ? String(extras.extras) : '',
    preavisoGiven: Boolean(extras && extras.preavisoGiven)
  });
}

function byId(result, id) {
  return result.lines.find((line) => line.id === id);
}

function testParsing() {
  assert.strictEqual(logic.parseAmount('1.500.000').value, 1500000);
  assert.strictEqual(logic.parseAmount('1.500.000,50').value, 1500000.5);
  assert.strictEqual(logic.parseAmount('$ 1.500.000').value, 1500000);
  assert.strictEqual(logic.parseAmount('1500000.50').value, 1500000.5);
  assert.strictEqual(logic.parseAmount('1500,5').value, 1500.5);
  assert.strictEqual(logic.parseAmount('1.50').value, 1.5);
  assert.strictEqual(logic.parseAmount('').empty, true);
  assert.strictEqual(logic.parseAmount('-10').negative, true);
  assert.strictEqual(logic.parseAmount('abc').invalid, true);
  assert.strictEqual(logic.parseDays('10,5').value, 10.5);
  assert.strictEqual(logic.parseDays('0').value, 0);
  assert.strictEqual(logic.parseDate('2024-02-29').d, 29);
  assert.strictEqual(logic.parseDate('2025-02-29'), null);
  assert.strictEqual(logic.parseDate('2026-13-01'), null);
}

function testValidation() {
  const empty = logic.calculate({ salary: '', start: '', end: '', vacationDays: '', extras: '' });
  assert.strictEqual(empty.ok, false);
  assert.ok(empty.errors.some((error) => error.field === 'sueldo'));
  assert.ok(empty.errors.some((error) => error.field === 'ingreso'));
  assert.ok(empty.errors.some((error) => error.field === 'egreso'));
  assert.ok(empty.errors.some((error) => error.field === 'vacaciones'));

  const order = logic.calculate({
    salary: '1000',
    start: '2024-05-01',
    end: '2024-05-01',
    vacationDays: '0'
  });
  assert.strictEqual(order.ok, false);
  assert.strictEqual(order.errors[0].field, 'egreso');

  const before = logic.calculate({
    salary: '1000',
    start: '2024-05-10',
    end: '2024-05-09',
    vacationDays: '0'
  });
  assert.strictEqual(before.ok, false);

  const negative = logic.calculate({
    salary: '-1',
    start: '2020-01-01',
    end: '2024-01-02',
    vacationDays: '-3',
    extras: '-5'
  });
  assert.strictEqual(negative.ok, false);
  assert.deepStrictEqual(negative.errors.map((error) => error.field), ['sueldo', 'vacaciones', 'extras']);

  const zeroSalary = logic.calculate({
    salary: '0',
    start: '2020-01-01',
    end: '2024-01-02',
    vacationDays: '0'
  });
  assert.strictEqual(zeroSalary.ok, false);
  assert.strictEqual(zeroSalary.errors[0].field, 'sueldo');

  const extrasEmpty = logic.calculate({
    salary: '1.000.000',
    start: '2020-01-01',
    end: '2024-06-15',
    vacationDays: '0',
    extras: '   '
  });
  assert.strictEqual(extrasEmpty.ok, true);
  assert.strictEqual(byId(extrasEmpty, 'extras').amount, 0);
}

function testFractionOfThreeMonths() {
  const exact = money(1000000, '2020-01-15', '2023-04-15');
  assert.strictEqual(exact.meta.completeYears, 3);
  assert.strictEqual(exact.meta.remainderMonths, 3);
  assert.strictEqual(exact.meta.remainderDays, 0);
  assert.strictEqual(exact.meta.fractionExceeds, false);
  assert.strictEqual(exact.meta.indemnityMonths, 3);
  assert.strictEqual(byId(exact, 'antiguedad').amount, 3000000);

  const over = money(1000000, '2020-01-15', '2023-04-16');
  assert.strictEqual(over.meta.remainderMonths, 3);
  assert.strictEqual(over.meta.remainderDays, 1);
  assert.strictEqual(over.meta.fractionExceeds, true);
  assert.strictEqual(over.meta.indemnityMonths, 4);
  assert.strictEqual(byId(over, 'antiguedad').amount, 4000000);

  const monthEnd = money(1000000, '2018-01-31', '2021-04-30');
  assert.strictEqual(monthEnd.meta.completeYears, 3);
  assert.strictEqual(monthEnd.meta.remainderMonths, 3);
  assert.strictEqual(monthEnd.meta.remainderDays, 0);
  assert.strictEqual(monthEnd.meta.indemnityMonths, 3);

  const dayAfterClamp = money(1000000, '2018-01-31', '2021-05-01');
  assert.strictEqual(dayAfterClamp.meta.indemnityMonths, 4);
}

function testRojasStyleDecember() {
  const result = money(1000000, '2015-12-01', '2022-12-12', { vacationDays: 10, extras: 50000 });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.meta.inTrial, false);
  assert.strictEqual(result.meta.completeYears, 7);
  assert.strictEqual(result.meta.remainderMonths, 0);
  assert.strictEqual(result.meta.remainderDays, 11);
  assert.strictEqual(result.meta.indemnityMonths, 7);
  assert.strictEqual(result.meta.preavisoMonths, 2);
  assert.strictEqual(result.meta.daysInMonth, 31);
  assert.strictEqual(result.meta.daysWorked, 12);
  assert.strictEqual(result.meta.integracionDays, 19);

  assert.strictEqual(byId(result, 'antiguedad').amount, 7000000);
  assert.strictEqual(byId(result, 'preaviso').amount, 2000000);
  assert.strictEqual(byId(result, 'sacPreaviso').amount, 166666.67);
  assert.strictEqual(byId(result, 'integracion').amount, 612903.23);
  assert.strictEqual(byId(result, 'sacIntegracion').amount, 51075.27);
  assert.strictEqual(byId(result, 'dias').amount, 387096.77);
  assert.strictEqual(result.meta.semesterDays, 184);
  assert.strictEqual(result.meta.semesterWorked, 165);
  assert.strictEqual(byId(result, 'sac').amount, 448369.57);
  assert.strictEqual(byId(result, 'vacaciones').amount, 400000);
  assert.strictEqual(byId(result, 'sacVacaciones').amount, 33333.33);
  assert.strictEqual(byId(result, 'extras').amount, 50000);

  const summed = result.lines.reduce((sum, line) => logic.roundCents(sum + line.amount), 0);
  assert.strictEqual(result.total, summed);
  assert.strictEqual(result.total, 11149444.84);
  assert.strictEqual(
    logic.roundCents(byId(result, 'dias').amount + byId(result, 'integracion').amount),
    1000000
  );
}

function testSacSecondSemester() {
  const result = money(1000000, '2020-01-01', '2026-11-15', { vacationDays: 0 });
  assert.strictEqual(result.meta.semesterName, 'segundo');
  assert.strictEqual(result.meta.semesterDays, 184);
  assert.strictEqual(result.meta.semesterWorked, 138);
  assert.strictEqual(byId(result, 'sac').amount, 375000);
  assert.strictEqual(result.meta.indemnityMonths, 7);
  assert.strictEqual(byId(result, 'integracion').amount, 500000);
  assert.strictEqual(byId(result, 'dias').amount, 500000);
}

function testTrialPeriod() {
  const inside = money(1000000, '2026-09-01', '2026-11-15', { vacationDays: 4 });
  assert.strictEqual(inside.meta.inTrial, true);
  assert.strictEqual(inside.meta.indemnityMonths, 0);
  assert.strictEqual(inside.meta.preavisoMonths, 0);
  assert.strictEqual(byId(inside, 'antiguedad').amount, 0);
  assert.strictEqual(byId(inside, 'preaviso').amount, 0);
  assert.strictEqual(byId(inside, 'integracion').amount, 0);
  assert.strictEqual(byId(inside, 'sacPreaviso').amount, 0);
  assert.strictEqual(byId(inside, 'sacIntegracion').amount, 0);
  assert.strictEqual(inside.meta.daysWorked, 15);
  assert.strictEqual(byId(inside, 'dias').amount, 500000);
  assert.strictEqual(inside.meta.semesterWorked, 76);
  assert.strictEqual(byId(inside, 'sac').amount, 206521.74);
  assert.strictEqual(byId(inside, 'vacaciones').amount, 160000);
  assert.ok(byId(inside, 'antiguedad').formula.indexOf('meses de prueba') !== -1);

  const anniversary = money(1000000, '2024-01-15', '2024-07-15');
  assert.strictEqual(anniversary.meta.inTrial, false);
  assert.strictEqual(anniversary.meta.completeYears, 0);
  assert.strictEqual(anniversary.meta.remainderMonths, 6);
  assert.strictEqual(anniversary.meta.indemnityMonths, 1);
  assert.strictEqual(anniversary.meta.preavisoMonths, 1);
  assert.strictEqual(byId(anniversary, 'antiguedad').amount, 1000000);

  const dayBefore = money(1000000, '2024-01-15', '2024-07-14');
  assert.strictEqual(dayBefore.meta.inTrial, true);
  assert.strictEqual(byId(dayBefore, 'antiguedad').amount, 0);

  const clamp = money(1000000, '2024-01-31', '2024-07-30');
  assert.strictEqual(clamp.meta.inTrial, true);
  const clampOut = money(1000000, '2024-01-31', '2024-07-31');
  assert.strictEqual(clampOut.meta.inTrial, false);
  assert.strictEqual(clampOut.meta.indemnityMonths, 1);
}

function testPreavisoThresholdAndCheckbox() {
  const five = money(1000000, '2020-01-15', '2025-01-15');
  assert.strictEqual(five.meta.completeYears, 5);
  assert.strictEqual(five.meta.preavisoMonths, 1);
  assert.strictEqual(byId(five, 'preaviso').amount, 1000000);
  assert.strictEqual(byId(five, 'sacPreaviso').amount, 83333.33);

  const over = money(1000000, '2020-01-15', '2025-01-16');
  assert.strictEqual(over.meta.preavisoMonths, 2);
  assert.strictEqual(over.meta.indemnityMonths, 5);
  assert.strictEqual(byId(over, 'preaviso').amount, 2000000);

  const given = money(1000000, '2015-12-01', '2022-12-12', { vacationDays: 10, extras: 50000, preavisoGiven: true });
  assert.strictEqual(byId(given, 'preaviso').amount, 0);
  assert.strictEqual(byId(given, 'sacPreaviso').amount, 0);
  assert.strictEqual(byId(given, 'integracion').amount, 0);
  assert.strictEqual(byId(given, 'sacIntegracion').amount, 0);
  assert.strictEqual(byId(given, 'antiguedad').amount, 7000000);
  assert.strictEqual(byId(given, 'dias').amount, 387096.77);
  assert.ok(byId(given, 'preaviso').formula.indexOf('te dieron el preaviso') !== -1);
}

function testLastDayAndPartialMonth() {
  const last = money(1000000, '2020-01-15', '2023-04-30');
  assert.strictEqual(last.meta.integracionApplies, false);
  assert.strictEqual(byId(last, 'integracion').amount, 0);
  assert.strictEqual(last.meta.daysWorked, 30);
  assert.strictEqual(byId(last, 'dias').amount, 1000000);

  const february = money(1000000, '2020-01-01', '2023-02-15');
  assert.strictEqual(february.meta.inTrial, false);
  assert.strictEqual(february.meta.daysInMonth, 28);
  assert.strictEqual(february.meta.daysWorked, 15);
  assert.strictEqual(february.meta.integracionDays, 13);
  assert.strictEqual(byId(february, 'dias').amount, logic.roundCents(1000000 * 15 / 28));
  assert.strictEqual(byId(february, 'integracion').amount, logic.roundCents(1000000 * 13 / 28));

  const fullLeap = money(1000000, '2020-01-01', '2024-02-29');
  assert.strictEqual(fullLeap.meta.daysWorked, 29);
  assert.strictEqual(byId(fullLeap, 'dias').amount, 1000000);
  assert.strictEqual(byId(fullLeap, 'integracion').amount, 0);

  const mid = money(800000, '2024-03-10', '2024-03-20');
  assert.strictEqual(mid.meta.inTrial, true);
  assert.strictEqual(mid.meta.startedMidMonth, true);
  assert.strictEqual(mid.meta.daysWorked, 11);
  assert.strictEqual(mid.meta.integracionDays, 0);
  assert.strictEqual(byId(mid, 'dias').amount, logic.roundCents(800000 * 11 / 31));
  assert.strictEqual(byId(mid, 'antiguedad').amount, 0);
  assert.strictEqual(byId(mid, 'sac').amount > 0, true);
}

function testLeapAnniversary() {
  const exact = money(1000000, '2024-02-29', '2025-02-28');
  assert.strictEqual(exact.meta.completeYears, 1);
  assert.strictEqual(exact.meta.remainderMonths, 0);
  assert.strictEqual(exact.meta.remainderDays, 0);
  assert.strictEqual(exact.meta.indemnityMonths, 1);

  const before = money(1000000, '2024-02-29', '2025-02-27');
  assert.strictEqual(before.meta.completeYears, 0);
  assert.strictEqual(before.meta.fractionExceeds, true);
  assert.strictEqual(before.meta.indemnityMonths, 1);
}

function testFormulasAndFormat() {
  const result = money(1000000, '2015-12-01', '2022-12-12', { vacationDays: 10, extras: '50.000' });
  result.lines.forEach((line) => {
    assert.ok(line.formula.length > 20, line.id);
    assert.strictEqual(logic.formatARS(line.amount).indexOf('$ '), 0);
  });
  assert.strictEqual(logic.formatARS(0), '$ 0,00');
  assert.strictEqual(logic.formatARS(166666.67), '$ 166.666,67');
  assert.strictEqual(logic.formatARS(7000000), '$ 7.000.000,00');
  assert.ok(byId(result, 'antiguedad').formula.indexOf('art. 245') !== -1);
  assert.ok(byId(result, 'sac').formula.indexOf('165') !== -1);
  assert.ok(byId(result, 'vacaciones').formula.indexOf('25') !== -1);
  assert.strictEqual(result.total, 11149444.84);
}

function testFirstSemesterPartialStart() {
  const result = money(1200000, '2026-02-01', '2026-04-10', { vacationDays: 0 });
  assert.strictEqual(result.meta.inTrial, true);
  assert.strictEqual(result.meta.semesterName, 'primer');
  assert.strictEqual(result.meta.semesterDays, 181);
  const worked = 31 + 28 + 10;
  assert.strictEqual(result.meta.semesterWorked, worked);
  assert.strictEqual(byId(result, 'sac').amount, logic.roundCents(600000 * worked / 181));
  assert.strictEqual(byId(result, 'antiguedad').amount, 0);
}

const tests = [
  testParsing,
  testValidation,
  testFractionOfThreeMonths,
  testRojasStyleDecember,
  testSacSecondSemester,
  testTrialPeriod,
  testPreavisoThresholdAndCheckbox,
  testLastDayAndPartialMonth,
  testLeapAnniversary,
  testFormulasAndFormat,
  testFirstSemesterPartialStart
];

tests.forEach((fn) => fn());
console.log('ok ' + tests.length + ' tests');
