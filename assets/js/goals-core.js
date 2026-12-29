(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalGoals = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var STORAGE_KEY = 'codecal_goals_v1';
  var VERSION = 1;
  var MAX_VALUE = 100000;

  function nowIso() {
    return new Date().toISOString();
  }

  function toInt(value) {
    var n = parseInt(value, 10);
    return isNaN(n) ? 0 : n;
  }

  function clampInt(value, min, max) {
    var n = toInt(value);
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function trimStr(value) {
    return value === undefined || value === null ? '' : String(value).trim();
  }

  function generateId() {
    return 'goal_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  }

  function normalizeGoal(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var now = nowIso();
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : generateId(),
      title: trimStr(raw.title),
      target: clampInt(raw.target, 0, MAX_VALUE),
      current: clampInt(raw.current, 0, MAX_VALUE),
      platform: trimStr(raw.platform),
      unit: trimStr(raw.unit),
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now
    };
  }

  function normalizeState(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var goals = [];
    if (Array.isArray(raw.goals)) {
      raw.goals.forEach(function (g) {
        if (g && typeof g === 'object') goals.push(normalizeGoal(g));
      });
    }
    return { version: VERSION, goals: goals };
  }

  function createGoalsStore(storage) {
    var memory = { version: VERSION, goals: [] };

    function read() {
      if (!storage) return JSON.parse(JSON.stringify(memory));
      try {
        var raw = storage.getItem(STORAGE_KEY);
        if (!raw) return JSON.parse(JSON.stringify(memory));
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          var normalized = normalizeState(parsed);
          return JSON.parse(JSON.stringify(normalized));
        }
        return JSON.parse(JSON.stringify(memory));
      } catch (e) {
        return JSON.parse(JSON.stringify(memory));
      }
    }

    function write(state) {
      var normalized = normalizeState(state);
      memory = JSON.parse(JSON.stringify(normalized));
      if (!storage) return;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      } catch (e) { /* storage unavailable or full */ }
    }

    return {
      add: function (goal) {
        var state = read();
        var normalized = normalizeGoal(goal);
        state.goals.push(normalized);
        write(state);
        return normalized;
      },
      update: function (id, patch) {
        if (typeof id !== 'string' || !id) return null;
        var state = read();
        var found = null;
        state.goals.forEach(function (g, i) {
          if (g.id === id) { found = i; }
        });
        if (found === null) return null;
        var updated = normalizeGoal(Object.assign({}, state.goals[found], patch));
        updated.id = id;
        state.goals[found] = updated;
        write(state);
        return updated;
      },
      remove: function (id) {
        if (typeof id !== 'string' || !id) return false;
        var state = read();
        var idx = -1;
        state.goals.forEach(function (g, i) { if (g.id === id) idx = i; });
        if (idx === -1) return false;
        state.goals.splice(idx, 1);
        write(state);
        return true;
      },
      list: function () {
        var state = read();
        return JSON.parse(JSON.stringify(state.goals));
      },
      clear: function () {
        write({ version: VERSION, goals: [] });
      },
      load: function () { return read(); },
      save: function (state) { write(state); }
    };
  }

  function computeProgress(goal) {
    if (!goal || typeof goal !== 'object') return { percent: 0, achieved: false };
    var target = Number(goal.target) || 0;
    var current = Number(goal.current) || 0;
    if (target <= 0) return { percent: 0, achieved: false };
    var percent = Math.min(100, Math.round((current / target) * 100));
    var achieved = current >= target;
    return { percent: percent, achieved: achieved };
  }

  function summarizeGoals(goals) {
    goals = Array.isArray(goals) ? goals : [];
    var total = goals.length;
    var achieved = 0;
    var active = 0;
    var thisWeek = 0;
    var weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    goals.forEach(function (g) {
      if (!g || typeof g !== 'object') return;
      var p = computeProgress(g);
      if (p.achieved) achieved++;
      else active++;
      var updated = Date.parse(g.updatedAt || '');
      if (!isNaN(updated) && updated >= weekAgo) thisWeek++;
    });
    return { total: total, active: active, achieved: achieved, thisWeek: thisWeek };
  }

  var storage = null;
  try { storage = root.localStorage; } catch (e) {}
  var defaultStore = createGoalsStore(storage);

  return {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    MAX_VALUE: MAX_VALUE,
    normalizeGoal: normalizeGoal,
    normalizeState: normalizeState,
    createGoalsStore: createGoalsStore,
    computeProgress: computeProgress,
    summarizeGoals: summarizeGoals,
    defaultStore: defaultStore
  };
});
