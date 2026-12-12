'use strict';

(function () {
  if (!window.LiquidacionLogic) return;

  var logic = window.LiquidacionLogic;
  var FIELDS = ['sueldo', 'ingreso', 'egreso', 'vacaciones', 'extras'];

  function read() {
    return {
      salary: document.getElementById('sueldo').value,
      start: document.getElementById('ingreso').value,
      end: document.getElementById('egreso').value,
      vacationDays: document.getElementById('vacaciones').value,
      extras: document.getElementById('extras').value,
      preavisoGiven: document.getElementById('preaviso').checked
    };
  }

  function clearFieldErrors() {
    FIELDS.forEach(function (id) {
      var input = document.getElementById(id);
      var error = document.getElementById('error-' + id);
      input.removeAttribute('aria-invalid');
      error.hidden = true;
      error.textContent = '';
    });
  }

  function pesos(amount) {
    var fragment = document.createDocumentFragment();
    fragment.append(document.createTextNode(logic.formatARS(amount)));
    var spoken = document.createElement('span');
    spoken.className = 'sr';
    spoken.textContent = ' pesos';
    fragment.append(spoken);
    return fragment;
  }

  function showErrors(errors) {
    clearFieldErrors();
    var box = document.getElementById('errores');
    box.replaceChildren();
    var title = document.createElement('p');
    title.className = 'error-title';
    title.textContent = errors.length === 1 ? 'Revisá este dato.' : 'Revisá estos datos.';
    var list = document.createElement('ul');
    errors.forEach(function (error) {
      var item = document.createElement('li');
      item.textContent = error.message;
      list.append(item);
      var field = document.getElementById('error-' + error.field);
      var input = document.getElementById(error.field);
      if (field) {
        field.hidden = false;
        field.textContent = error.message;
      }
      if (input) input.setAttribute('aria-invalid', 'true');
    });
    box.append(title, list);
    box.hidden = false;
    document.getElementById('resultado').hidden = true;
    var first = document.getElementById(errors[0].field);
    if (first) first.focus();
  }

  function showResult(result) {
    var box = document.getElementById('errores');
    box.hidden = true;
    box.replaceChildren();
    clearFieldErrors();

    var list = document.getElementById('desglose');
    list.replaceChildren();
    result.lines.forEach(function (item) {
      var rowItem = document.createElement('li');
      rowItem.className = 'item';
      var row = document.createElement('div');
      row.className = 'item-row';
      var name = document.createElement('p');
      name.className = 'item-name';
      name.textContent = item.label;
      var amount = document.createElement('p');
      amount.className = 'item-amount';
      amount.append(pesos(item.amount));
      row.append(name, amount);
      var formula = document.createElement('p');
      formula.className = 'item-formula';
      formula.textContent = item.formula;
      rowItem.append(row, formula);
      list.append(rowItem);
    });

    document.getElementById('total-num').replaceChildren(pesos(result.total));
    var section = document.getElementById('resultado');
    section.hidden = false;
    var heading = document.getElementById('titulo-resultado');
    heading.focus();
  }

  document.getElementById('form').addEventListener('submit', function (event) {
    event.preventDefault();
    var result = logic.calculate(read());
    if (!result.ok) showErrors(result.errors);
    else showResult(result);
  });
})();
