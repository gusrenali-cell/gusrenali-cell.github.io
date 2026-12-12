'use strict';

(function () {
  if (!window.RetoLogic) return;

  var SUGGESTIONS = [
    { id: 'agua', name: 'Tomar agua', emoji: '💧' },
    { id: 'leer', name: 'Leer 10 minutos', emoji: '📖' },
    { id: 'caminar', name: 'Caminar', emoji: '🚶' },
    { id: 'ordenar', name: 'Ordenar la semana', emoji: '🗓️' },
    { id: 'dormir', name: 'Dormir temprano', emoji: '🌙' },
    { id: 'estirar', name: 'Estirar 5 minutos', emoji: '🧘' }
  ];

  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var DOW = [
    { short: 'Lu', long: 'lunes' },
    { short: 'Ma', long: 'martes' },
    { short: 'Mi', long: 'miércoles' },
    { short: 'Ju', long: 'jueves' },
    { short: 'Vi', long: 'viernes' },
    { short: 'Sá', long: 'sábado' },
    { short: 'Do', long: 'domingo' }
  ];

  var state = load();
  var draft = null;
  var justSaved = false;
  var feedbackOverride = null;
  var monthCursor = startOfMonth(new Date());
  var toastTimer = 0;
  var confettiToken = 0;

  function capital(text) {
    if (!text) return '';
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function formatLong(date) {
    return capital(DIAS[date.getDay()]) + ' ' + date.getDate() + ' de ' + MESES[date.getMonth()];
  }

  function formatMonth(date) {
    return capital(MESES[date.getMonth()]) + ' ' + date.getFullYear();
  }

  function etiquetaDias(n) {
    return n === 1 ? '1 día' : n + ' días';
  }

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function monthIndex(date) {
    return date.getFullYear() * 12 + date.getMonth();
  }

  function newId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return 'h-' + crypto.randomUUID();
    return 'h-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function load() {
    try {
      var raw = localStorage.getItem(RetoLogic.STORAGE_KEY);
      if (!raw) return RetoLogic.emptyState();
      return RetoLogic.normalizeState(JSON.parse(raw));
    } catch (err) {
      return RetoLogic.emptyState();
    }
  }

  function persist() {
    try {
      localStorage.setItem(RetoLogic.STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      toast('No pudimos guardar en este dispositivo.');
      return false;
    }
  }

  function sameIds(a, b) {
    var left = a || [];
    var right = b || [];
    if (left.length !== right.length) return false;
    var seen = Object.create(null);
    left.forEach(function (id) { seen[id] = true; });
    return right.every(function (id) { return seen[id]; });
  }

  function knownSet() {
    var known = Object.create(null);
    state.habits.forEach(function (habit) { known[habit.id] = true; });
    return known;
  }

  function ensureDraft() {
    var key = RetoLogic.localDateKey(new Date());
    if (draft && draft.date === key) return;
    var known = knownSet();
    var saved = state.days[key] || [];
    var ids = saved.filter(function (id) { return known[id]; });
    draft = { date: key, ids: ids.slice() };
    if (ids.length !== saved.length) {
      state.days = RetoLogic.applyToday(state.days, key, ids);
      persist();
    }
  }

  function withDraft(days, key, ids) {
    return RetoLogic.applyToday(days, key, ids);
  }

  function toast(message) {
    var el = document.getElementById('toast');
    el.textContent = '';
    el.classList.add('show');
    el.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
      el.textContent = '';
    }, 4200);
  }

  function burstConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var canvas = document.getElementById('confetti');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colors = ['#5b21b6', '#f6c453', '#37c48b', '#ff8a5b', '#ff5d8f', '#2f6fed'];
    var parts = [];
    for (var i = 0; i < 72; i++) {
      parts.push({
        x: w * 0.5 + (Math.random() - 0.5) * 40,
        y: h * 0.32,
        vx: (Math.random() - 0.5) * 11,
        vy: -Math.random() * 12 - 3,
        g: 0.28 + Math.random() * 0.12,
        s: 6 + Math.random() * 7,
        c: colors[i % colors.length],
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        life: 1
      });
    }
    var token = ++confettiToken;
    var frame = 0;
    function tick() {
      if (token !== confettiToken) return;
      ctx.clearRect(0, 0, w, h);
      parts.forEach(function (p) {
        p.vy += p.g;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        p.life -= 0.012;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s * 0.55);
        ctx.restore();
      });
      frame += 1;
      if (frame < 95) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    }
    requestAnimationFrame(tick);
  }

  function renderHeader() {
    var now = new Date();
    var stats = RetoLogic.summarize(state.days, now);
    document.getElementById('fecha').textContent = formatLong(now);
    document.getElementById('pill-emoji').textContent = stats.level.current.emoji;
    document.getElementById('pill-nivel').textContent = stats.level.current.name;
  }

  function renderInicio() {
    var now = new Date();
    var stats = RetoLogic.summarize(state.days, now);
    var card = document.getElementById('streak-card');
    var emoji = document.getElementById('racha-emoji');
    document.getElementById('racha-num').textContent = String(stats.streak);
    document.getElementById('racha-sub').textContent = stats.streak === 0
      ? 'Sin racha activa'
      : (stats.streak === 1 ? 'día seguido' : 'días seguidos');
    document.getElementById('mejor-inline').textContent = 'Mejor racha: ' + etiquetaDias(stats.best);
    emoji.textContent = stats.streak > 0 ? '🔥' : '🌱';
    emoji.classList.toggle('is-hot', stats.streak > 0);
    card.classList.toggle('is-hot', stats.streak > 0);

    document.getElementById('nivel-emoji').textContent = stats.level.current.emoji;
    document.getElementById('nivel-nombre').textContent = stats.level.current.name;
    document.getElementById('puntos-num').textContent = String(stats.points);
    document.getElementById('puntos-hoy').textContent = stats.todayDone
      ? 'Hoy: ' + stats.todayPoints
      : 'Hoy todavía no suma';

    var pct = Math.round(stats.level.progress * 100);
    var bar = document.getElementById('progreso');
    var fill = document.getElementById('progreso-fill');
    var label = document.getElementById('progreso-etiqueta');
    var text = document.getElementById('progreso-texto');
    bar.setAttribute('aria-valuenow', String(pct));
    fill.style.width = pct + '%';
    if (!stats.level.next) {
      label.textContent = 'Nivel máximo';
      text.textContent = 'Llegaste a ' + stats.level.current.name + ', el nivel más alto.';
    } else {
      label.textContent = stats.level.current.name + ' → ' + stats.level.next.name;
      text.textContent = stats.level.remaining === 1
        ? 'Te falta 1 punto para ' + stats.level.next.name + '.'
        : 'Te faltan ' + stats.level.remaining + ' puntos para ' + stats.level.next.name + '.';
    }
    bar.setAttribute('aria-valuetext', text.textContent);

    var banner = document.getElementById('banner-hoy');
    banner.classList.remove('is-good', 'is-warn', 'is-neutral');
    if (stats.todayDone) {
      banner.classList.add('is-good');
      banner.textContent = 'Hoy ya está cumplido. Sumaste ' + stats.todayPoints + ' puntos.';
    } else if (stats.streak > 0) {
      banner.classList.add('is-neutral');
      banner.textContent = 'La racha sigue viva. Si completás hoy, seguís.';
    } else if (stats.completedDays > 0) {
      banner.classList.add('is-warn');
      banner.textContent = 'Se cortó la racha. Hoy podés empezar otra.';
    } else {
      banner.classList.add('is-neutral');
      banner.textContent = 'Elegí un par de hábitos y marcá el primero.';
    }
    document.getElementById('cta-hoy').textContent = stats.todayDone
      ? 'Editá el día de hoy'
      : 'Hacé el reto de hoy';
  }

  function renderLevelList() {
    var ul = document.getElementById('niveles');
    ul.replaceChildren();
    RetoLogic.LEVELS.forEach(function (level) {
      var li = document.createElement('li');
      li.textContent = level.min === 0
        ? level.name + ': desde el inicio'
        : level.name + ': ' + level.min + ' puntos';
      ul.append(li);
    });
  }

  function renderLista() {
    ensureDraft();
    var lista = document.getElementById('lista');
    lista.replaceChildren();
    if (!state.habits.length) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'Todavía no elegiste hábitos. Sumá uno de los sugeridos o inventá el tuyo.';
      lista.append(empty);
      return;
    }
    state.habits.forEach(function (habit) {
      var row = document.createElement('div');
      row.className = 'habit';
      var checked = draft.ids.indexOf(habit.id) !== -1;
      if (checked) row.classList.add('is-on');

      var label = document.createElement('label');
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.value = habit.id;
      input.checked = checked;
      var emoji = document.createElement('span');
      emoji.setAttribute('aria-hidden', 'true');
      emoji.textContent = habit.emoji || '⭐';
      var name = document.createElement('span');
      name.className = 'habit-name';
      name.textContent = habit.name;
      label.append(input, emoji, name);

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn-quitar';
      remove.dataset.remove = habit.id;
      remove.setAttribute('aria-label', 'Quitar ' + habit.name);
      remove.textContent = 'Quitar';

      row.append(label, remove);
      lista.append(row);
    });
  }

  function renderSugeridos() {
    var box = document.getElementById('sugeridos');
    box.replaceChildren();
    var have = Object.create(null);
    state.habits.forEach(function (habit) {
      have[habit.id] = true;
      have[habit.name.toLowerCase()] = true;
    });
    SUGGESTIONS.forEach(function (sug) {
      var added = Boolean(have[sug.id] || have[sug.name.toLowerCase()]);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.add = sug.id;
      btn.disabled = added;
      btn.setAttribute('aria-label', added ? sug.name + ', ya está en tu lista' : 'Sumar ' + sug.name);
      var emoji = document.createElement('span');
      emoji.setAttribute('aria-hidden', 'true');
      emoji.textContent = sug.emoji;
      var name = document.createElement('span');
      name.textContent = sug.name;
      btn.append(emoji, name);
      if (added) {
        var tag = document.createElement('span');
        tag.className = 'chip-tag';
        tag.textContent = 'Listo';
        btn.append(tag);
      }
      box.append(btn);
    });
  }

  function renderPreview() {
    ensureDraft();
    var now = new Date();
    var key = RetoLogic.localDateKey(now);
    var nextDays = withDraft(state.days, key, draft.ids);
    var points = RetoLogic.pointsOn(nextDays, key, now);
    var streak = RetoLogic.currentStreak(nextDays, now);
    var el = document.getElementById('preview');
    if (!draft.ids.length) {
      el.textContent = streak > 0
        ? 'Sin marcas, hoy no suma. La racha quedaría en ' + etiquetaDias(streak) + '.'
        : 'Marcá al menos un hábito para que el día cuente.';
      return;
    }
    el.textContent = 'Si guardás ahora: ' + points + ' puntos hoy y racha de ' + etiquetaDias(streak) + '.';
  }

  function renderStatus() {
    var box = document.getElementById('feedback');
    var title = document.getElementById('feedback-title');
    var text = document.getElementById('feedback-text');
    var jump = document.getElementById('btn-ver-racha');
    box.classList.remove('is-party', 'is-calm', 'is-empty');
    if (justSaved && feedbackOverride) {
      box.hidden = false;
      box.classList.add(feedbackOverride.tone);
      title.textContent = feedbackOverride.title;
      text.textContent = feedbackOverride.text;
      jump.hidden = feedbackOverride.kind !== 'first';
      return;
    }
    jump.hidden = true;
    var now = new Date();
    var stats = RetoLogic.summarize(state.days, now);
    ensureDraft();
    if (stats.todayDone && sameIds(state.days[stats.todayKey] || [], draft.ids)) {
      box.hidden = false;
      box.classList.add('is-calm');
      title.textContent = 'Hoy ya está guardado';
      text.textContent = 'Sumaste ' + stats.todayPoints + ' puntos hoy. Total: ' + stats.points + '. Si lo editás, no se duplica.';
      return;
    }
    box.hidden = true;
    title.textContent = '';
    text.textContent = '';
  }

  function placeHoyBlocks() {
    var feedback = document.getElementById('feedback');
    var list = document.querySelector('#view-hoy .habit-card');
    var sug = document.getElementById('bloque-sugeridos');
    var form = document.getElementById('form-habito');
    var preview = document.getElementById('preview');
    var save = document.getElementById('btn-guardar');
    if (!state.habits.length) feedback.after(sug, form, list, preview, save);
    else feedback.after(list, preview, save, sug, form);
  }

  function renderHoy() {
    renderLista();
    renderSugeridos();
    renderPreview();
    renderStatus();
    placeHoyBlocks();
  }

  function dayState(key, todayKey, firstKey, done) {
    if (key > todayKey) return 'future';
    if (key === todayKey) return done ? 'done' : 'pending';
    if (done) return 'done';
    if (firstKey && key > firstKey) return 'miss';
    return 'idle';
  }

  function dayLabel(date, kind) {
    var label = capital(DIAS[date.getDay()]) + ' ' + date.getDate() + ' de ' + MESES[date.getMonth()];
    if (kind === 'done') return label + ', hecho';
    if (kind === 'miss') return label + ', salteado';
    if (kind === 'pending') return label + ', hoy pendiente';
    if (kind === 'future') return label + ', todavía no llega';
    return label + ', antes de empezar';
  }

  function renderRacha() {
    var now = new Date();
    var stats = RetoLogic.summarize(state.days, now);
    var hero = document.getElementById('racha-hero');
    hero.classList.toggle('is-hot', stats.streak > 0);
    document.getElementById('racha-grande').textContent = String(stats.streak);
    document.getElementById('racha-grande-label').textContent = stats.streak === 0
      ? 'Sin racha activa'
      : (stats.streak === 1 ? 'día seguido' : 'días seguidos');
    document.getElementById('mejor-grande').textContent = 'Mejor racha: ' + etiquetaDias(stats.best);
    document.getElementById('cumplidos').textContent = 'Días cumplidos: ' + stats.completedDays;

    var current = startOfMonth(now);
    var min = new Date(current.getFullYear(), current.getMonth() - 11, 1);
    document.getElementById('mes-prev').disabled = monthIndex(monthCursor) <= monthIndex(min);
    document.getElementById('mes-next').disabled = monthIndex(monthCursor) >= monthIndex(current);
    document.getElementById('mes-label').textContent = formatMonth(monthCursor);

    var year = monthCursor.getFullYear();
    var month = monthCursor.getMonth();
    var first = new Date(year, month, 1);
    var pad = (first.getDay() + 6) % 7;
    var count = new Date(year, month + 1, 0).getDate();
    var todayKey = stats.todayKey;
    var keys = Object.keys(state.days).filter(function (key) {
      return RetoLogic.isValidKey(key) && key <= todayKey && (state.days[key] || []).length > 0;
    }).sort();
    var firstKey = keys[0] || null;

    var cal = document.getElementById('calendario');
    cal.replaceChildren();
    var head = document.createElement('div');
    head.className = 'cal-row';
    head.setAttribute('role', 'row');
    DOW.forEach(function (dow) {
      var cell = document.createElement('div');
      cell.className = 'dow';
      cell.setAttribute('role', 'columnheader');
      cell.title = dow.long;
      cell.textContent = dow.short;
      var sr = document.createElement('span');
      sr.className = 'sr';
      sr.textContent = ' ' + dow.long;
      cell.append(sr);
      head.append(cell);
    });
    cal.append(head);
    cal.setAttribute('role', 'grid');
    cal.setAttribute('aria-readonly', 'true');
    cal.setAttribute('aria-labelledby', 'mes-label');

    var cells = [];
    for (var i = 0; i < pad; i++) cells.push(null);
    for (var day = 1; day <= count; day++) cells.push(new Date(year, month, day));
    while (cells.length % 7 !== 0) cells.push(null);

    var hechos = 0;
    var salteados = 0;
    for (var c = 0; c < cells.length; c += 7) {
      var row = document.createElement('div');
      row.className = 'cal-row';
      row.setAttribute('role', 'row');
      for (var k = 0; k < 7; k++) {
        var date = cells[c + k];
        var cell = document.createElement('div');
        cell.setAttribute('role', 'gridcell');
        if (!date) {
          cell.className = 'day is-pad';
          cell.setAttribute('aria-hidden', 'true');
          row.append(cell);
          continue;
        }
        var key = RetoLogic.localDateKey(date);
        var done = Boolean(state.days[key] && state.days[key].length);
        var kind = dayState(key, todayKey, firstKey, done);
        if (kind === 'done') hechos += 1;
        if (kind === 'miss') salteados += 1;
        cell.className = 'day is-' + kind + (key === todayKey ? ' is-today' : '');
        cell.dataset.date = key;
        cell.dataset.state = kind;
        cell.setAttribute('aria-label', dayLabel(date, kind));
        var num = document.createElement('span');
        num.textContent = String(date.getDate());
        var mark = document.createElement('span');
        mark.className = 'mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = kind === 'done' ? '✓' : (kind === 'miss' ? '–' : (kind === 'pending' ? '•' : ''));
        cell.append(num, mark);
        row.append(cell);
      }
      cal.append(row);
    }

    var resumen = document.getElementById('mes-resumen');
    if (hechos === 0 && salteados === 0) {
      resumen.textContent = 'En este mes todavía no hay días marcados.';
    } else {
      var hechosTxt = hechos === 1 ? '1 día hecho' : hechos + ' días hechos';
      var saltoTxt = salteados === 0 ? 'ninguno salteado' : (salteados === 1 ? '1 salteado' : salteados + ' salteados');
      resumen.textContent = 'En este mes: ' + hechosTxt + ' y ' + saltoTxt + '.';
    }
  }

  function render() {
    renderHeader();
    renderInicio();
    renderHoy();
    renderRacha();
  }

  function viewFromHash() {
    var name = (location.hash || '').replace(/^#/, '');
    if (name === 'inicio' || name === 'hoy' || name === 'racha') return name;
    return 'inicio';
  }

  function showView(name, opts) {
    opts = opts || {};
    if (name !== 'inicio' && name !== 'hoy' && name !== 'racha') name = 'inicio';
    if (opts.updateHash) {
      var next = '#' + name;
      if (location.hash !== next) history.replaceState(null, '', next);
    }
    document.querySelectorAll('main [data-view]').forEach(function (el) {
      el.hidden = el.getAttribute('data-view') !== name;
    });
    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      if (btn.dataset.view === name) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    if (name === 'hoy') ensureDraft();
    render();
    var titles = { inicio: 'Inicio', hoy: 'Hoy', racha: 'Racha' };
    document.title = titles[name] + ' — Reto Diario';
    if (opts.focus) {
      var heading = document.getElementById('titulo-' + name);
      if (heading) heading.focus();
    }
  }

  function addHabit(habit) {
    var name = String(habit.name || '').trim().replace(/\s+/g, ' ');
    if (!name) {
      toast('Escribí un nombre corto.');
      return false;
    }
    if (name.length > 40) {
      toast('Usá un nombre de hasta 40 caracteres.');
      return false;
    }
    var dup = state.habits.some(function (item) {
      return item.id === habit.id || item.name.toLowerCase() === name.toLowerCase();
    });
    if (dup) {
      toast('Ese hábito ya está en tu lista.');
      return false;
    }
    if (state.habits.length >= 24) {
      toast('Llegaste al máximo de 24 hábitos.');
      return false;
    }
    var previous = state.habits;
    state.habits = previous.concat([{ id: habit.id, name: name, emoji: habit.emoji || '⭐' }]);
    if (!persist()) {
      state.habits = previous;
      return false;
    }
    toast('Sumamos «' + name + '».');
    renderHoy();
    return true;
  }

  function removeHabit(id) {
    var habit = null;
    state.habits.forEach(function (item) {
      if (item.id === id) habit = item;
    });
    if (!habit) return;
    var previousHabits = state.habits;
    var previousDays = state.days;
    var key = RetoLogic.localDateKey(new Date());
    state.habits = state.habits.filter(function (item) { return item.id !== id; });
    ensureDraft();
    if (draft && draft.date === key) {
      draft.ids = draft.ids.filter(function (item) { return item !== id; });
    }
    if ((state.days[key] || []).indexOf(id) !== -1) {
      state.days = RetoLogic.applyToday(state.days, key, (state.days[key] || []).filter(function (item) {
        return item !== id;
      }));
    }
    if (!persist()) {
      state.habits = previousHabits;
      state.days = previousDays;
      draft = null;
      ensureDraft();
      toast('No pudimos guardar el cambio.');
      return;
    }
    justSaved = false;
    render();
    toast('Quitamos «' + habit.name + '».');
  }

  function saveToday() {
    var now = new Date();
    var key = RetoLogic.localDateKey(now);
    ensureDraft();
    if (!draft || draft.date !== key) {
      draft = null;
      ensureDraft();
      render();
      toast('Cambió el día. Revisá la lista y volvé a guardar.');
      return;
    }
    var ids = draft.ids.slice();
    var prev = (state.days[key] || []).slice();
    if (!ids.length && !prev.length) {
      toast('Marcá al menos un hábito para que el día cuente.');
      return;
    }
    var before = RetoLogic.summarize(state.days, now);
    if (sameIds(prev, ids)) {
      toast('Ese día ya estaba guardado. Los puntos siguen en ' + before.points + ', sin duplicar.');
      return;
    }
    var nextDays = RetoLogic.applyToday(state.days, key, ids);
    var after = RetoLogic.summarize(nextDays, now);
    var previousDays = state.days;
    state.days = nextDays;
    if (!persist()) {
      state.days = previousDays;
      return;
    }
    var firstTime = prev.length === 0 && ids.length > 0;
    var leveled = after.level.current.name !== before.level.current.name && after.points > before.points;
    var tone = 'is-calm';
    var title = 'Cambios guardados';
    var text = 'Hoy vale ' + after.todayPoints + ' puntos. El total queda en ' + after.points + '.';
    var kind = 'update';
    if (ids.length === 0) {
      kind = 'clear';
      tone = 'is-empty';
      title = 'Día sin marcas';
      text = 'Hoy no cuenta para la racha.';
    } else if (firstTime) {
      kind = 'first';
      tone = 'is-party';
      title = '¡Día completo!';
      text = leveled
        ? 'Hoy sumaste ' + after.todayPoints + ' puntos. Llevás ' + etiquetaDias(after.streak) + ' de racha. ¡Subiste a ' + after.level.current.name + '!'
        : 'Hoy sumaste ' + after.todayPoints + ' puntos. Llevás ' + etiquetaDias(after.streak) + ' de racha y estás en ' + after.level.current.name + '.';
      burstConfetti();
    } else if (leveled) {
      text += ' ¡Subiste a ' + after.level.current.name + '!';
    }
    feedbackOverride = { kind: kind, tone: tone, title: title, text: text };
    justSaved = true;
    render();
    toast(title + ' ' + text);
    var heading = document.getElementById('feedback-title');
    if (heading && !document.getElementById('feedback').hidden) heading.focus();
  }

  function resetData() {
    state = RetoLogic.emptyState();
    draft = null;
    justSaved = false;
    feedbackOverride = null;
    monthCursor = startOfMonth(new Date());
    if (!persist()) return;
    toast('Listo. Empezás de cero.');
    showView('inicio', { updateHash: true, focus: true });
  }

  function shiftMonth(delta) {
    var now = new Date();
    var current = startOfMonth(now);
    var min = new Date(current.getFullYear(), current.getMonth() - 11, 1);
    var next = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + delta, 1);
    if (monthIndex(next) < monthIndex(min) || monthIndex(next) > monthIndex(current)) return;
    monthCursor = next;
    renderRacha();
  }

  function bind() {
    document.querySelector('.nav').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-view]');
      if (!btn) return;
      showView(btn.dataset.view, { updateHash: true, focus: true });
    });
    document.getElementById('cta-hoy').addEventListener('click', function () {
      showView('hoy', { updateHash: true, focus: true });
    });
    document.getElementById('btn-ver-racha').addEventListener('click', function () {
      showView('racha', { updateHash: true, focus: true });
    });
    document.getElementById('btn-guardar').addEventListener('click', saveToday);
    document.getElementById('form-habito').addEventListener('submit', function (event) {
      event.preventDefault();
      var input = document.getElementById('nuevo-habito');
      if (addHabit({ id: newId(), name: input.value, emoji: '⭐' })) {
        input.value = '';
        input.focus();
      }
    });
    document.getElementById('sugeridos').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-add]');
      if (!btn || btn.disabled) return;
      var sug = null;
      SUGGESTIONS.forEach(function (item) {
        if (item.id === btn.dataset.add) sug = item;
      });
      if (sug) addHabit(sug);
    });
    document.getElementById('lista').addEventListener('change', function (event) {
      var input = event.target;
      if (!input || input.type !== 'checkbox') return;
      ensureDraft();
      var id = input.value;
      if (input.checked) {
        if (draft.ids.indexOf(id) === -1) draft.ids.push(id);
      } else {
        draft.ids = draft.ids.filter(function (item) { return item !== id; });
      }
      var row = input.closest('.habit');
      if (row) row.classList.toggle('is-on', input.checked);
      justSaved = false;
      renderPreview();
      renderStatus();
    });
    document.getElementById('lista').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-remove]');
      if (!btn) return;
      removeHabit(btn.dataset.remove);
    });
    document.getElementById('mes-prev').addEventListener('click', function () { shiftMonth(-1); });
    document.getElementById('mes-next').addEventListener('click', function () { shiftMonth(1); });

    var dialog = document.getElementById('dialogo-borrar');
    document.getElementById('btn-borrar').addEventListener('click', function () {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else if (window.confirm('¿Seguro que querés borrar todos los hábitos, los puntos y la racha? No se puede deshacer.')) resetData();
    });
    document.getElementById('cancelar-borrar').addEventListener('click', function () { dialog.close(); });
    document.getElementById('confirmar-borrar').addEventListener('click', function () {
      dialog.close();
      resetData();
    });

    window.addEventListener('hashchange', function () {
      showView(viewFromHash(), { updateHash: false, focus: false });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var key = RetoLogic.localDateKey(new Date());
      if (draft && draft.date !== key) {
        draft = null;
        justSaved = false;
        feedbackOverride = null;
        ensureDraft();
        monthCursor = startOfMonth(new Date());
        render();
        toast('Empezó un día nuevo.');
      } else {
        renderHeader();
      }
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var script = document.querySelector('script[src$="app.js"]');
    if (!script) return;
    var base = new URL('./', script.src);
    navigator.serviceWorker.register(new URL('sw.js', base), { scope: './' }).catch(function () {});
  }

  bind();
  renderLevelList();
  var rawHash = (location.hash || '').replace(/^#/, '');
  var initial = viewFromHash();
  showView(initial, { updateHash: rawHash !== '' && rawHash !== initial, focus: false });
  registerServiceWorker();
})();
