(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalSubscribePlans = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var STORAGE_KEY = 'codecal_subscribe_plans_v1';
  var SCHEMA_VERSION = 1;
  var MAX_PLANS = 20;
  var MAX_NAME_LEN = 60;
  var MAX_URLS = 500;
  var HTTP_URL = /^https?:\/\/\S+$/i;

  function safeGet(storage) {
    try {
      return storage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function safeSet(storage, value) {
    try {
      storage.setItem(STORAGE_KEY, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function newId() {
    return 'plan_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function cleanName(name) {
    if (typeof name !== 'string') return '';
    return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LEN);
  }

  function cleanUrls(urls) {
    if (!Array.isArray(urls)) return [];
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < urls.length && out.length < MAX_URLS; i++) {
      var url = urls[i];
      if (typeof url !== 'string') continue;
      var trimmed = url.trim();
      if (!HTTP_URL.test(trimmed) || seen[trimmed]) continue;
      seen[trimmed] = true;
      out.push(trimmed);
    }
    return out;
  }

  function emptyState() {
    return { version: SCHEMA_VERSION, activeId: null, plans: [] };
  }

  function normalizePlans(raw) {
    var state = emptyState();
    if (!raw || typeof raw !== 'object') return state;
    var list = Array.isArray(raw) ? raw : (Array.isArray(raw.plans) ? raw.plans : []);
    var seenIds = Object.create(null);
    var seenNames = Object.create(null);
    for (var i = 0; i < list.length && state.plans.length < MAX_PLANS; i++) {
      var item = list[i];
      if (!item || typeof item !== 'object') continue;
      var name = cleanName(item.name);
      if (!name || seenNames[name]) continue;
      var id = typeof item.id === 'string' && item.id.trim() && !seenIds[item.id]
        ? item.id.trim().slice(0, 80)
        : newId();
      seenIds[id] = true;
      seenNames[name] = true;
      state.plans.push({
        id: id,
        name: name,
        urls: cleanUrls(item.urls),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      });
    }
    var activeId = typeof raw.activeId === 'string' ? raw.activeId : null;
    state.activeId = activeId && seenIds[activeId] ? activeId : (state.plans.length ? state.plans[0].id : null);
    return state;
  }

  function parseStored(raw) {
    if (raw === null || raw === undefined) return emptyState();
    try {
      return normalizePlans(JSON.parse(raw));
    } catch (e) {
      return emptyState();
    }
  }

  function exportPlans(state) {
    var normalized = normalizePlans(state);
    return JSON.stringify({
      app: 'CodeCalSubscribePlans',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      activeId: normalized.activeId,
      plans: normalized.plans
    }, null, 2);
  }

  function importPlans(json, mode, currentState) {
    var payload = json;
    if (typeof json === 'string') {
      try {
        payload = JSON.parse(json);
      } catch (e) {
        return { ok: false, reason: 'invalid_json', state: emptyState() };
      }
    }
    if (!payload || typeof payload !== 'object') {
      return { ok: false, reason: 'invalid_payload', state: emptyState() };
    }
    if (payload.app !== undefined && payload.app !== 'CodeCalSubscribePlans') {
      return { ok: false, reason: 'wrong_app', state: emptyState() };
    }
    if (payload.schemaVersion !== undefined && payload.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, reason: 'unsupported_version', state: emptyState() };
    }
    if (!Array.isArray(payload.plans)) {
      return { ok: false, reason: 'no_plans', state: emptyState() };
    }
    var incoming = normalizePlans(payload);
    if (!incoming.plans.length) {
      return { ok: false, reason: 'empty_plans', state: emptyState() };
    }
    var effectiveMode = mode === 'replace' ? 'replace' : 'merge';
    var mergeFrom = effectiveMode === 'replace' ? emptyState() : normalizePlans(currentState);
    var result = emptyState();
    var seenNames = Object.create(null);
    var seenIds = Object.create(null);
    var added = 0;
    var skipped = 0;
    for (var i = 0; i < mergeFrom.plans.length && result.plans.length < MAX_PLANS; i++) {
      var p = mergeFrom.plans[i];
      seenNames[p.name] = true;
      seenIds[p.id] = true;
      result.plans.push(p);
      added++;
    }
    for (var j = 0; j < incoming.plans.length && result.plans.length < MAX_PLANS; j++) {
      var q = incoming.plans[j];
      if (seenNames[q.name]) {
        skipped++;
        continue;
      }
      var id = seenIds[q.id] ? newId() : q.id;
      seenIds[id] = true;
      seenNames[q.name] = true;
      result.plans.push({
        id: id,
        name: q.name,
        urls: q.urls,
        createdAt: q.createdAt,
        updatedAt: q.updatedAt
      });
      added++;
    }
    var desiredActive = incoming.activeId;
    var activeExists = result.plans.some(function (p) { return p.id === desiredActive; });
    result.activeId = (effectiveMode === 'replace' && activeExists)
      ? desiredActive
      : (result.plans.length ? result.plans[0].id : null);
    return {
      ok: true,
      reason: 'import_ok',
      mode: effectiveMode,
      added: added,
      skipped: skipped,
      state: result
    };
  }

  function createPlanStore(storage) {
    function load() {
      return parseStored(safeGet(storage));
    }

    function persist(state) {
      var normalized = normalizePlans(state);
      if (!safeSet(storage, JSON.stringify(normalized))) {
        return { ok: false, reason: 'set_failed', state: normalized };
      }
      return { ok: true, reason: 'saved', state: normalized };
    }

    function findByName(state, name) {
      return state.plans.find(function (p) { return p.name === name; }) || null;
    }

    function findById(state, id) {
      return state.plans.find(function (p) { return p.id === id; }) || null;
    }

    return {
      load: load,
      persist: persist,
      getPlans: function () { return load().plans; },
      getActivePlan: function () {
        var state = load();
        return findById(state, state.activeId);
      },
      setActive: function (id) {
        var state = load();
        if (!findById(state, id)) return { ok: false, reason: 'not_found', state: state };
        state.activeId = id;
        return persist(state);
      },
      create: function (name, urls, now) {
        var clean = cleanName(name);
        if (!clean) return { ok: false, reason: 'invalid_name' };
        var state = load();
        if (findByName(state, clean)) return { ok: false, reason: 'duplicate_name', state: state };
        if (state.plans.length >= MAX_PLANS) return { ok: false, reason: 'limit_reached', state: state };
        var ts = now || new Date().toISOString();
        var plan = { id: newId(), name: clean, urls: cleanUrls(urls), createdAt: ts, updatedAt: ts };
        state.plans.push(plan);
        state.activeId = plan.id;
        var saved = persist(state);
        return { ok: saved.ok, reason: saved.ok ? 'created' : 'set_failed', plan: plan, state: saved.state };
      },
      update: function (id, patch, now) {
        var state = load();
        var plan = findById(state, id);
        if (!plan) return { ok: false, reason: 'not_found', state: state };
        var nextName = patch && patch.name !== undefined ? cleanName(patch.name) : plan.name;
        if (!nextName) return { ok: false, reason: 'invalid_name', state: state };
        var conflict = findByName(state, nextName);
        if (conflict && conflict.id !== id) return { ok: false, reason: 'duplicate_name', state: state };
        plan.name = nextName;
        if (patch && patch.urls !== undefined) plan.urls = cleanUrls(patch.urls);
        plan.updatedAt = now || new Date().toISOString();
        var saved = persist(state);
        return { ok: saved.ok, reason: saved.ok ? 'updated' : 'set_failed', plan: plan, state: saved.state };
      },
      rename: function (id, name, now) {
        return this.update(id, { name: name }, now);
      },
      remove: function (id) {
        var state = load();
        var before = state.plans.length;
        state.plans = state.plans.filter(function (p) { return p.id !== id; });
        if (state.plans.length === before) return { ok: false, reason: 'not_found', state: state };
        if (state.activeId === id) {
          state.activeId = state.plans.length ? state.plans[0].id : null;
        }
        var saved = persist(state);
        return { ok: saved.ok, reason: saved.ok ? 'removed' : 'set_failed', state: saved.state };
      },
      importJson: function (json, mode) {
        var result = importPlans(json, mode, load());
        if (!result.ok) return result;
        var saved = persist(result.state);
        return {
          ok: saved.ok,
          reason: saved.ok ? 'import_ok' : 'set_failed',
          mode: result.mode,
          added: result.added,
          skipped: result.skipped,
          state: saved.state
        };
      },
      exportJson: function () {
        return exportPlans(load());
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_PLANS: MAX_PLANS,
    MAX_NAME_LEN: MAX_NAME_LEN,
    MAX_URLS: MAX_URLS,
    cleanName: cleanName,
    cleanUrls: cleanUrls,
    normalizePlans: normalizePlans,
    exportPlans: exportPlans,
    importPlans: importPlans,
    createPlanStore: createPlanStore
  };
});
