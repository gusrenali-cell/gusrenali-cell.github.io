/* Reto Diario — reglas puras (fechas, racha, puntos, niveles).
   La fecha es la del navegador, con getFullYear/getMonth/getDate.
   No usar toISOString ni Date.parse('YYYY-MM-DD'): eso es UTC y en
   Argentina el día cambia a la noche. */
(function () {
  'use strict';

  var POINTS_PER_HABIT = 10;
  var STREAK_BONUS_PER_DAY = 5;
  var STREAK_BONUS_CAP = 7;
  var STORAGE_KEY = 'reto-diario-v1';

  var LEVELS = [
    { name: 'Semilla', min: 0, emoji: '🌱' },
    { name: 'Brote', min: 40, emoji: '🌿' },
    { name: 'Tallo', min: 100, emoji: '🪴' },
    { name: 'Árbol', min: 200, emoji: '🌳' },
    { name: 'Bosque', min: 400, emoji: '🌲' }
  ];

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function localDateKey(date) {
    var d = date instanceof Date ? date : new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseKey(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function isValidKey(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    return localDateKey(parseKey(key)) === key;
  }

  function shiftKey(key, delta) {
    var next = parseKey(key);
    next.setDate(next.getDate() + delta);
    return localDateKey(next);
  }

  function emptyState() {
    return { version: 1, habits: [], days: {} };
  }

  function habitCount(list) {
    if (!Array.isArray(list)) return 0;
    var seen = Object.create(null);
    var n = 0;
    for (var i = 0; i < list.length; i++) {
      var id = list[i];
      if (typeof id !== 'string' || !id || seen[id]) continue;
      seen[id] = true;
      n += 1;
    }
    return n;
  }

  function uniqueIds(list) {
    var out = [];
    var seen = Object.create(null);
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i++) {
      var id = list[i];
      if (typeof id !== 'string') continue;
      id = id.trim();
      if (!id || id.length > 64 || seen[id]) continue;
      seen[id] = true;
      out.push(id);
    }
    return out;
  }

  function normalizeState(raw) {
    var state = emptyState();
    if (!raw || typeof raw !== 'object') return state;
    var seen = Object.create(null);
    var habits = Array.isArray(raw.habits) ? raw.habits : [];
    for (var i = 0; i < habits.length; i++) {
      var h = habits[i];
      if (!h || typeof h.id !== 'string' || typeof h.name !== 'string') continue;
      var id = h.id.trim().slice(0, 64);
      var name = h.name.trim().replace(/\s+/g, ' ').slice(0, 40);
      if (!id || !name || seen[id]) continue;
      seen[id] = true;
      var emoji = typeof h.emoji === 'string' && h.emoji.trim() ? h.emoji.trim().slice(0, 8) : '⭐';
      state.habits.push({ id: id, name: name, emoji: emoji });
    }
    var days = raw.days && typeof raw.days === 'object' ? raw.days : {};
    Object.keys(days).forEach(function (key) {
      if (!isValidKey(key)) return;
      var ids = uniqueIds(days[key]);
      if (ids.length) state.days[key] = ids;
    });
    return state;
  }

  function applyToday(days, key, ids) {
    var next = {};
    Object.keys(days || {}).forEach(function (k) {
      next[k] = days[k];
    });
    var unique = uniqueIds(ids);
    if (!isValidKey(key) || !unique.length) delete next[key];
    else next[key] = unique;
    return next;
  }

  function clampDays(days, today) {
    var todayKey = localDateKey(today);
    var out = Object.create(null);
    Object.keys(days || {}).forEach(function (key) {
      if (!isValidKey(key) || key > todayKey) return;
      if (habitCount(days[key]) <= 0) return;
      out[key] = uniqueIds(days[key]);
    });
    return out;
  }

  function currentStreak(days, today) {
    var done = clampDays(days, today);
    var cursor = localDateKey(today);
    if (!done[cursor]) cursor = shiftKey(cursor, -1);
    var streak = 0;
    while (done[cursor]) {
      streak += 1;
      cursor = shiftKey(cursor, -1);
      if (streak > 5000) break;
    }
    return streak;
  }

  function bestStreak(days, today) {
    var keys = Object.keys(clampDays(days, today)).sort();
    var best = 0;
    var run = 0;
    var prev = null;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      run = prev && key === shiftKey(prev, 1) ? run + 1 : 1;
      prev = key;
      if (run > best) best = run;
    }
    return best;
  }

  function streakEnding(done, key) {
    var cursor = key;
    var streak = 0;
    while (done[cursor]) {
      streak += 1;
      cursor = shiftKey(cursor, -1);
      if (streak > 5000) break;
    }
    return streak;
  }

  function dayPoints(count, streakLen) {
    if (count <= 0) return 0;
    var bonus = streakLen >= 2 ? STREAK_BONUS_PER_DAY * Math.min(streakLen, STREAK_BONUS_CAP) : 0;
    return count * POINTS_PER_HABIT + bonus;
  }

  function pointsOn(days, key, today) {
    if (!isValidKey(key) || key > localDateKey(today)) return 0;
    var done = clampDays(days, today);
    if (!done[key]) return 0;
    return dayPoints(done[key].length, streakEnding(done, key));
  }

  function totalPoints(days, today) {
    var done = clampDays(days, today);
    return Object.keys(done).reduce(function (sum, key) {
      return sum + dayPoints(done[key].length, streakEnding(done, key));
    }, 0);
  }

  function levelFor(points) {
    var safe = points > 0 ? points : 0;
    var index = 0;
    for (var i = 0; i < LEVELS.length; i++) {
      if (safe >= LEVELS[i].min) index = i;
    }
    var current = LEVELS[index];
    var next = LEVELS[index + 1] || null;
    if (!next) {
      return { current: current, next: null, progress: 1, remaining: 0, points: safe };
    }
    var span = next.min - current.min;
    var gained = safe - current.min;
    return {
      current: current,
      next: next,
      progress: Math.min(1, Math.max(0, gained / span)),
      remaining: Math.max(0, next.min - safe),
      points: safe
    };
  }

  function summarize(days, today) {
    var done = clampDays(days, today);
    var todayKey = localDateKey(today);
    var points = totalPoints(days, today);
    return {
      todayKey: todayKey,
      points: points,
      streak: currentStreak(days, today),
      best: bestStreak(days, today),
      level: levelFor(points),
      todayHabits: done[todayKey] ? done[todayKey].length : 0,
      todayPoints: pointsOn(days, todayKey, today),
      todayDone: Boolean(done[todayKey]),
      completedDays: Object.keys(done).length
    };
  }

  var api = {
    POINTS_PER_HABIT: POINTS_PER_HABIT,
    STREAK_BONUS_PER_DAY: STREAK_BONUS_PER_DAY,
    STREAK_BONUS_CAP: STREAK_BONUS_CAP,
    STORAGE_KEY: STORAGE_KEY,
    LEVELS: LEVELS,
    localDateKey: localDateKey,
    parseKey: parseKey,
    isValidKey: isValidKey,
    shiftKey: shiftKey,
    emptyState: emptyState,
    normalizeState: normalizeState,
    applyToday: applyToday,
    habitCount: habitCount,
    currentStreak: currentStreak,
    bestStreak: bestStreak,
    dayPoints: dayPoints,
    pointsOn: pointsOn,
    totalPoints: totalPoints,
    levelFor: levelFor,
    summarize: summarize
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.RetoLogic = api;
})();
