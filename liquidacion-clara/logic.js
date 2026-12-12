/* Liquidación Clara — estimación de liquidación final por despido sin causa.
   Reglas vigentes desde la Ley 27.802 (B.O. 6/3/2026), sobre la LCT 20.744.
   Fechas de calendario: no usar Date.parse('YYYY-MM-DD'), que es UTC.
   No aplica el tope convencional del art. 245. */
(function () {
  'use strict';

  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var TRIAL_MONTHS = 6;
  var MAX_AMOUNT = 1e12;

  function lastDay(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function compare(a, b) {
    if (a.y !== b.y) return a.y < b.y ? -1 : 1;
    if (a.m !== b.m) return a.m < b.m ? -1 : 1;
    if (a.d !== b.d) return a.d < b.d ? -1 : 1;
    return 0;
  }

  function addMonths(date, months) {
    var index = date.m - 1 + months;
    var year = date.y + Math.floor(index / 12);
    var month = index % 12;
    if (month < 0) {
      month += 12;
      year -= 1;
    }
    month += 1;
    return { y: year, m: month, d: Math.min(date.d, lastDay(year, month)) };
  }

  function daysInclusive(a, b) {
    var ms = Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d);
    return Math.round(ms / 86400000) + 1;
  }

  function roundCents(n) {
    if (!isFinite(n)) return 0;
    var sign = n < 0 ? -1 : 1;
    return sign * Math.round(Math.abs(n) * 100) / 100;
  }

  function formatARS(amount) {
    var rounded = roundCents(amount);
    var negative = rounded < 0;
    var cents = Math.round(Math.abs(rounded) * 100);
    var whole = Math.floor(cents / 100);
    var frac = cents % 100;
    var body = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    var fracText = frac < 10 ? '0' + frac : String(frac);
    return (negative ? '- ' : '') + '$ ' + body + ',' + fracText;
  }

  function formatCount(n) {
    var rounded = roundCents(n);
    if (Math.abs(rounded - Math.round(rounded)) < 0.001) return String(Math.round(rounded));
    var text = rounded.toFixed(2).replace(/0$/, '').replace(/\.0$/, '');
    return text.replace('.', ',');
  }

  function plural(count, one, many) {
    return formatCount(count) + ' ' + (Math.abs(count - 1) < 0.001 ? one : many);
  }

  function seniorityPhrase(years, months, days) {
    var parts = [];
    if (years) parts.push(plural(years, 'año', 'años'));
    if (months) parts.push(plural(months, 'mes', 'meses'));
    if (days || !parts.length) parts.push(plural(days, 'día', 'días'));
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return parts[0] + ' y ' + parts[1];
    return parts[0] + ', ' + parts[1] + ' y ' + parts[2];
  }

  function parseDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    if (year < 1900 || year > 2100) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > lastDay(year, month)) return null;
    return { y: year, m: month, d: day };
  }

  function parseAmount(raw) {
    if (raw == null) return { empty: true };
    var text = String(raw).trim().replace(/\s+/g, '').replace(/\$/g, '');
    if (!text) return { empty: true };
    if (text.charAt(0) === '-') return { negative: true };
    if (!/^[\d.,]+$/.test(text)) return { invalid: true };

    var normalized;
    var hasComma = text.indexOf(',') !== -1;
    var hasDot = text.indexOf('.') !== -1;
    if (hasComma && hasDot) {
      if (text.lastIndexOf(',') > text.lastIndexOf('.')) normalized = text.replace(/\./g, '').replace(',', '.');
      else normalized = text.replace(/,/g, '');
    } else if (hasComma) {
      var bits = text.split(',');
      if (bits.length !== 2 || bits[0] === '') return { invalid: true };
      normalized = bits[0] + '.' + bits[1];
    } else if (hasDot) {
      var parts = text.split('.');
      if (parts.length > 2) {
        var thousands = parts.slice(1).every(function (part) { return part.length === 3; });
        if (!thousands || parts[0] === '') return { invalid: true };
        normalized = parts.join('');
      } else if (parts[1].length === 3) {
        normalized = parts.join('');
      } else {
        normalized = text;
      }
    } else {
      normalized = text;
    }

    if (!/^\d+(\.\d+)?$/.test(normalized)) return { invalid: true };
    var value = Number(normalized);
    if (!isFinite(value)) return { invalid: true };
    return { value: value };
  }

  function parseDays(raw) {
    if (raw == null) return { empty: true };
    var text = String(raw).trim().replace(/\s+/g, '');
    if (!text) return { empty: true };
    if (text.charAt(0) === '-') return { negative: true };
    text = text.replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(text)) return { invalid: true };
    var value = Number(text);
    if (!isFinite(value)) return { invalid: true };
    return { value: value };
  }

  function pushError(errors, field, message) {
    errors.push({ field: field, message: message });
  }

  function prepare(input) {
    input = input || {};
    var errors = [];

    var salary = parseAmount(input.salary);
    var salaryValue = null;
    if (salary.negative) pushError(errors, 'sueldo', 'El sueldo no puede ser negativo.');
    else if (salary.empty) pushError(errors, 'sueldo', 'Ingresá el mejor sueldo mensual bruto.');
    else if (salary.invalid) pushError(errors, 'sueldo', 'El sueldo no es un número válido. Podés usar 1500000 o 1.500.000,50.');
    else if (salary.value === 0) pushError(errors, 'sueldo', 'Ingresá un sueldo mayor a cero.');
    else if (salary.value > MAX_AMOUNT) pushError(errors, 'sueldo', 'Revisá el sueldo: el número es demasiado grande.');
    else salaryValue = roundCents(salary.value);

    var startRaw = String(input.start || '').trim();
    var endRaw = String(input.end || '').trim();
    var start = parseDate(startRaw);
    var end = parseDate(endRaw);
    if (!startRaw) pushError(errors, 'ingreso', 'Ingresá la fecha de ingreso.');
    else if (!start) pushError(errors, 'ingreso', 'La fecha de ingreso no es válida.');
    if (!endRaw) pushError(errors, 'egreso', 'Ingresá la fecha de egreso.');
    else if (!end) pushError(errors, 'egreso', 'La fecha de egreso no es válida.');
    else if (start && compare(end, start) <= 0) {
      pushError(errors, 'egreso', 'La fecha de egreso tiene que ser posterior a la de ingreso.');
    }

    var vacation = parseDays(input.vacationDays);
    var vacationValue = null;
    if (vacation.negative) pushError(errors, 'vacaciones', 'Los días de vacaciones no pueden ser negativos.');
    else if (vacation.empty) pushError(errors, 'vacaciones', 'Ingresá los días de vacaciones no gozadas. Si no te deben, poné 0.');
    else if (vacation.invalid) pushError(errors, 'vacaciones', 'Los días de vacaciones no son un número válido.');
    else if (vacation.value > MAX_AMOUNT) pushError(errors, 'vacaciones', 'Revisá los días de vacaciones: el número es demasiado grande.');
    else vacationValue = roundCents(vacation.value);

    var extrasRaw = input.extras;
    var extras = parseAmount(extrasRaw);
    var extrasValue = 0;
    if (extras.negative) pushError(errors, 'extras', 'Los extras no pueden ser negativos.');
    else if (extras.invalid) pushError(errors, 'extras', 'Los extras no son un número válido. Podés usar 50000 o 50.000,50.');
    else if (!extras.empty && extras.value > MAX_AMOUNT) pushError(errors, 'extras', 'Revisá los extras: el número es demasiado grande.');
    else if (!extras.empty) extrasValue = roundCents(extras.value);

    if (errors.length) return { ok: false, errors: errors };
    return {
      ok: true,
      value: {
        salary: salaryValue,
        start: start,
        end: end,
        vacationDays: vacationValue,
        extras: extrasValue,
        preavisoGiven: Boolean(input.preavisoGiven)
      }
    };
  }

  function completeYears(start, end) {
    var years = end.y - start.y;
    if (compare(addMonths(start, years * 12), end) > 0) years -= 1;
    return years < 0 ? 0 : years;
  }

  function remainder(start, end, years) {
    var anchor = addMonths(start, years * 12);
    var months = 0;
    while (months < 12 && compare(addMonths(anchor, months + 1), end) <= 0) months += 1;
    var after = addMonths(anchor, months);
    var days = Math.round((Date.UTC(end.y, end.m - 1, end.d) - Date.UTC(after.y, after.m - 1, after.d)) / 86400000);
    return { months: months, days: days };
  }

  function serviceMeta(value) {
    var start = value.start;
    var end = value.end;
    var years = completeYears(start, end);
    var rest = remainder(start, end, years);
    var anchor = addMonths(start, years * 12);
    var fractionExceeds = compare(end, addMonths(anchor, 3)) > 0;
    var inTrial = compare(end, addMonths(start, TRIAL_MONTHS)) < 0;
    var counted = years + (fractionExceeds ? 1 : 0);
    var indemnityMonths = inTrial ? 0 : Math.max(1, counted);
    var preavisoMonths = 0;
    if (!inTrial) preavisoMonths = compare(end, addMonths(start, 5 * 12)) <= 0 ? 1 : 2;

    var monthStart = { y: end.y, m: end.m, d: 1 };
    var workedFrom = compare(start, monthStart) > 0 ? start : monthStart;
    var daysWorked = daysInclusive(workedFrom, end);
    var daysInMonth = lastDay(end.y, end.m);
    var integracionDays = daysInMonth - end.d;
    var preavisoApplies = !inTrial && !value.preavisoGiven;
    var integracionApplies = preavisoApplies && integracionDays > 0;

    var semesterStart = end.m <= 6
      ? { y: end.y, m: 1, d: 1 }
      : { y: end.y, m: 7, d: 1 };
    var semesterEnd = end.m <= 6
      ? { y: end.y, m: 6, d: 30 }
      : { y: end.y, m: 12, d: 31 };
    var semesterFrom = compare(start, semesterStart) > 0 ? start : semesterStart;

    return {
      completeYears: years,
      remainderMonths: rest.months,
      remainderDays: rest.days,
      fractionExceeds: fractionExceeds,
      inTrial: inTrial,
      indemnityMonths: indemnityMonths,
      preavisoMonths: preavisoMonths,
      preavisoGiven: value.preavisoGiven,
      preavisoApplies: preavisoApplies,
      daysWorked: daysWorked,
      daysInMonth: daysInMonth,
      startedMidMonth: compare(start, monthStart) > 0,
      integracionDays: integracionApplies ? integracionDays : 0,
      integracionApplies: integracionApplies,
      semesterName: end.m <= 6 ? 'primer' : 'segundo',
      semesterDays: daysInclusive(semesterStart, semesterEnd),
      semesterWorked: daysInclusive(semesterFrom, end)
    };
  }

  function line(id, label, amount, formula) {
    return { id: id, label: label, amount: roundCents(amount), formula: formula };
  }

  function settle(value) {
    var salary = value.salary;
    var meta = serviceMeta(value);
    var monthName = MESES[value.end.m - 1];
    var tiempo = seniorityPhrase(meta.completeYears, meta.remainderMonths, meta.remainderDays);

    var antiguedad = salary * meta.indemnityMonths;
    var formulaAntiguedad;
    if (meta.inTrial) {
      formulaAntiguedad = 'Trabajaste ' + tiempo + ', dentro de los primeros 6 meses de prueba. En ese período el despido sin causa no paga indemnización por antigüedad (arts. 92 bis y 245).';
    } else if (meta.completeYears + (meta.fractionExceeds ? 1 : 0) < 1) {
      formulaAntiguedad = 'Trabajaste ' + tiempo + '. Corresponde un sueldo por cada año, y la fracción solo suma otro si pasa de 3 meses (art. 245). No llega, así que se aplica el mínimo de un sueldo: ' + formatARS(salary) + '.';
    } else if (meta.remainderMonths === 0 && meta.remainderDays === 0) {
      formulaAntiguedad = 'Trabajaste ' + tiempo + ', justo en años enteros. Es un sueldo por cada año, con un mínimo de un sueldo (art. 245): ' + plural(meta.indemnityMonths, 'sueldo', 'sueldos') + ' × ' + formatARS(salary) + '.';
    } else if (meta.fractionExceeds) {
      formulaAntiguedad = 'Trabajaste ' + tiempo + '. Un sueldo por cada año, y esta fracción pasa de 3 meses, así que suma un sueldo más (art. 245): ' + plural(meta.indemnityMonths, 'sueldo', 'sueldos') + ' × ' + formatARS(salary) + '.';
    } else {
      formulaAntiguedad = 'Trabajaste ' + tiempo + '. Un sueldo por cada año. La fracción no pasa de 3 meses, así que no suma otro (art. 245): ' + plural(meta.indemnityMonths, 'sueldo', 'sueldos') + ' × ' + formatARS(salary) + '.';
    }

    var preaviso = meta.preavisoApplies ? roundCents(salary * meta.preavisoMonths) : 0;
    var formulaPreaviso;
    if (meta.inTrial) {
      formulaPreaviso = 'Durante los primeros 6 meses de prueba no hay obligación de preavisar (art. 231). Este rubro queda en cero.';
    } else if (value.preavisoGiven) {
      formulaPreaviso = 'Marcaste que te dieron el preaviso. No corresponde la indemnización que lo reemplaza (art. 232).';
    } else if (meta.preavisoMonths === 1) {
      formulaPreaviso = 'Tu antigüedad no supera los 5 años, así que el preaviso es 1 mes de sueldo. Como no te lo dieron, se paga esa indemnización (arts. 231 y 232): ' + formatARS(salary) + '.';
    } else {
      formulaPreaviso = 'Tu antigüedad supera los 5 años, así que el preaviso es 2 meses de sueldo. Como no te lo dieron, se paga esa indemnización (arts. 231 y 232): 2 × ' + formatARS(salary) + '.';
    }

    var sacPreaviso = roundCents(preaviso / 12);
    var formulaSacPreaviso = preaviso > 0
      ? 'El preaviso reemplaza sueldo, y el sueldo lleva aguinaldo. Es un doceavo de ' + formatARS(preaviso) + '.'
      : 'No hay indemnización de preaviso, así que no hay aguinaldo sobre ese rubro.';

    var integracion = meta.integracionApplies ? roundCents(salary * meta.integracionDays / meta.daysInMonth) : 0;
    var formulaIntegracion;
    if (meta.inTrial) {
      formulaIntegracion = 'Durante el período de prueba no corresponde integrar el mes de despido (art. 233).';
    } else if (value.preavisoGiven) {
      formulaIntegracion = 'Como te dieron el preaviso, no corresponde la integración del mes (art. 233).';
    } else if (value.end.d === meta.daysInMonth) {
      formulaIntegracion = 'El egreso es el último día de ' + monthName + '. No quedan días para integrar (art. 233).';
    } else {
      var faltan = meta.integracionDays === 1
        ? 'Falta 1 día'
        : 'Faltan ' + meta.integracionDays + ' días';
      formulaIntegracion = faltan + ' para terminar ' + monthName + ', que tiene ' + meta.daysInMonth + ' días. Sueldo ÷ ' + meta.daysInMonth + ' × ' + meta.integracionDays + ' (art. 233).';
    }

    var sacIntegracion = roundCents(integracion / 12);
    var formulaSacIntegracion = integracion > 0
      ? 'La integración también reemplaza sueldo. Es un doceavo de ' + formatARS(integracion) + '.'
      : 'No hay integración del mes, así que no hay aguinaldo sobre ese rubro.';

    var dias = roundCents(salary * meta.daysWorked / meta.daysInMonth);
    var formulaDias;
    if (meta.startedMidMonth) {
      formulaDias = 'En ' + monthName + ' trabajaste del ' + value.start.d + ' al ' + value.end.d + ' (' + plural(meta.daysWorked, 'día', 'días') + ', con el día de egreso). Sueldo ÷ ' + meta.daysInMonth + ' × ' + meta.daysWorked + '. Es solo el mes del egreso.';
    } else {
      formulaDias = 'En ' + monthName + ' de ' + value.end.y + ' trabajaste ' + plural(meta.daysWorked, 'día', 'días') + ', con el día de egreso incluido. Sueldo ÷ ' + meta.daysInMonth + ' días del mes × ' + meta.daysWorked + '. Es solo el mes del egreso.';
    }

    var sac = roundCents((salary / 2) * meta.semesterWorked / meta.semesterDays);
    var semestre = meta.semesterName === 'primer' ? 'Primer' : 'Segundo';
    var formulaSac = 'El aguinaldo del semestre es la mitad del mejor sueldo, en proporción a los días trabajados (arts. 122 y 123). ' +
      semestre + ' semestre de ' + value.end.y + ': ' + meta.semesterDays + ' días. Trabajaste ' + meta.semesterWorked + '. Mitad del sueldo × ' + meta.semesterWorked + ' ÷ ' + meta.semesterDays + '. Si cobraste menos en otros meses, puede ser más bajo.';

    var vacaciones = roundCents(value.vacationDays * salary / 25);
    var formulaVacaciones = value.vacationDays === 0
      ? 'No cargaste días de vacaciones no gozadas, así que este rubro es cero.'
      : 'Cada día se paga como el sueldo dividido 25 (arts. 155 y 156). ' + formatCount(value.vacationDays) + ' × ' + formatARS(salary) + ' ÷ 25.';

    var sacVacaciones = roundCents(vacaciones / 12);
    var formulaSacVacaciones = vacaciones > 0
      ? 'Las vacaciones no gozadas también llevan aguinaldo: un doceavo de ' + formatARS(vacaciones) + '.'
      : 'Sin vacaciones no gozadas, no hay aguinaldo sobre ese rubro.';

    var formulaExtras = value.extras > 0
      ? 'Importe que cargaste aparte, por ejemplo horas extra o comisiones adeudadas. No cambia el sueldo que usamos de base.'
      : 'No cargaste un importe extra. Si te deben horas extra o comisiones, podés sumarlas acá.';

    var lines = [
      line('antiguedad', 'Indemnización por antigüedad', antiguedad, formulaAntiguedad),
      line('preaviso', 'Indemnización sustitutiva de preaviso', preaviso, formulaPreaviso),
      line('sacPreaviso', 'SAC sobre preaviso', sacPreaviso, formulaSacPreaviso),
      line('integracion', 'Integración del mes de despido', integracion, formulaIntegracion),
      line('sacIntegracion', 'SAC sobre integración', sacIntegracion, formulaSacIntegracion),
      line('dias', 'Días trabajados del mes', dias, formulaDias),
      line('sac', 'SAC proporcional', sac, formulaSac),
      line('vacaciones', 'Vacaciones no gozadas', vacaciones, formulaVacaciones),
      line('sacVacaciones', 'SAC sobre vacaciones', sacVacaciones, formulaSacVacaciones),
      line('extras', 'Extras', value.extras, formulaExtras)
    ];

    var totalCents = lines.reduce(function (sum, item) {
      return sum + Math.round(item.amount * 100);
    }, 0);
    var total = totalCents / 100;
    return { lines: lines, total: total, meta: meta };
  }

  function calculate(input) {
    var ready = prepare(input);
    if (!ready.ok) return ready;
    var result = settle(ready.value);
    result.ok = true;
    return result;
  }

  var api = {
    TRIAL_MONTHS: TRIAL_MONTHS,
    lastDay: lastDay,
    addMonths: addMonths,
    compare: compare,
    parseDate: parseDate,
    parseAmount: parseAmount,
    parseDays: parseDays,
    roundCents: roundCents,
    formatARS: formatARS,
    prepare: prepare,
    settle: settle,
    calculate: calculate,
    serviceMeta: serviceMeta
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.LiquidacionLogic = api;
})();
