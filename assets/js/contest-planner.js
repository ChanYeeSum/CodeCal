(function (root, factory) {
  var core;
  if (typeof module !== 'undefined' && module.exports) {
    core = require('./contest-core.js');
  } else {
    core = root.CodeCalCore;
  }
  var api = factory(core);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalPlanner = api;
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';

  var STORAGE_KEY = 'codecal_availability_v1';
  var TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
  var WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  function getContestWindow(contest) {
    if (!contest || typeof contest !== 'object') return null;
    var start = core.parseStart(contest.start_time);
    if (!start) return null;
    var startMs = start.getTime();
    var endMs = startMs + core.parseDurationMs(contest.duration);
    return { startMs: startMs, endMs: endMs };
  }

  function overlaps(a, b) {
    // 半开区间 [start, end)：端点相接不算冲突
    return a.startMs < b.endMs && b.startMs < a.endMs;
  }

  function findFavoriteConflicts(contests, favorites) {
    var result = [];
    if (!Array.isArray(contests) || !Array.isArray(favorites)) return result;
    var favoriteSet = {};
    favorites.forEach(function (url) {
      if (typeof url === 'string') favoriteSet[url] = true;
    });
    if (!Object.keys(favoriteSet).length) return result;

    // 同一 URL 只保留首个条目，且不与自身比较
    var seen = {};
    var items = [];
    contests.forEach(function (contest) {
      if (!contest || typeof contest !== 'object') return;
      var url = typeof contest.url === 'string' ? contest.url : '';
      if (!favoriteSet[url] || seen[url]) return;
      var window = getContestWindow(contest);
      if (!window) return;
      seen[url] = true;
      items.push({
        url: url,
        name: String(contest.name || contest.url || ''),
        platform: String(contest.platform || ''),
        startMs: window.startMs,
        endMs: window.endMs,
        conflicts: []
      });
    });

    for (var i = 0; i < items.length; i++) {
      for (var j = 0; j < items.length; j++) {
        if (i === j) continue;
        if (overlaps(items[i], items[j])) {
          items[i].conflicts.push({
            url: items[j].url,
            name: items[j].name,
            platform: items[j].platform,
            startMs: items[j].startMs,
            endMs: items[j].endMs
          });
        }
      }
    }

    items.forEach(function (item) {
      if (item.conflicts.length) {
        item.conflicts.sort(function (a, b) {
          return a.startMs - b.startMs || String(a.name).localeCompare(String(b.name));
        });
        result.push(item);
      }
    });
    result.sort(function (a, b) {
      return a.startMs - b.startMs || String(a.name).localeCompare(String(b.name));
    });
    return result;
  }

  function normalizeAvailability(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var days = raw.days;
    if (!days || typeof days !== 'object' || Array.isArray(days)) return null;
    var normalized = {};
    WEEKDAY_KEYS.forEach(function (key) {
      var day = days[key];
      if (!day || typeof day !== 'object') return;
      var start = typeof day.start === 'string' ? day.start.trim() : '';
      var end = typeof day.end === 'string' ? day.end.trim() : '';
      if (!TIME_PATTERN.test(start) || !TIME_PATTERN.test(end)) return;
      if (end <= start) return; // 首版不支持跨午夜时段
      normalized[key] = { start: start, end: end };
    });
    if (!Object.keys(normalized).length) return null;
    return { days: normalized };
  }

  function weekdayKeyOf(startMs) {
    var parts = core.getParts(new Date(startMs));
    if (!parts) return null;
    var utc = Date.UTC(parts.year, parts.month - 1, parts.day);
    return WEEKDAY_KEYS[new Date(utc).getUTCDay()];
  }

  function windowMsOf(day, baseParts) {
    var dayKey = baseParts.year + '-' + String(baseParts.month).padStart(2, '0') + '-' + String(baseParts.day).padStart(2, '0');
    var start = core.parseStart(dayKey + ' ' + day.start + ':00');
    var end = core.parseStart(dayKey + ' ' + day.end + ':00');
    if (!start || !end) return null;
    return { startMs: start.getTime(), endMs: end.getTime() };
  }

  function assessAvailability(contest, availability) {
    var normalized = normalizeAvailability(availability);
    if (!normalized) return 'unknown';
    var window = getContestWindow(contest);
    if (!window) return 'unknown';
    var parts = core.getParts(new Date(window.startMs));
    if (!parts) return 'unknown';
    var weekday = weekdayKeyOf(window.startMs);
    var day = normalized.days[weekday];
    if (!day) return 'unavailable';
    var slot = windowMsOf(day, parts);
    if (!slot) return 'unavailable';
    return (window.startMs >= slot.startMs && window.endMs <= slot.endMs) ? 'available' : 'unavailable';
  }

  function createAvailabilityStore(storage) {
    var memory = null;

    function read() {
      if (!storage) return memory;
      try {
        var raw = storage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return normalizeAvailability(JSON.parse(raw));
      } catch (e) {
        return memory;
      }
    }

    function write(value) {
      memory = value;
      if (!storage) return;
      try {
        if (value === null) {
          if (typeof storage.removeItem === 'function') storage.removeItem(STORAGE_KEY);
          else storage.setItem(STORAGE_KEY, '');
        } else {
          storage.setItem(STORAGE_KEY, JSON.stringify(value));
        }
      } catch (e) {
        // 隐私模式或存储已满时保留内存状态
      }
    }

    return {
      load: function () { return read(); },
      save: function (value) { write(normalizeAvailability(value)); },
      clear: function () { write(null); }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    WEEKDAY_KEYS: WEEKDAY_KEYS,
    getContestWindow: getContestWindow,
    findFavoriteConflicts: findFavoriteConflicts,
    normalizeAvailability: normalizeAvailability,
    assessAvailability: assessAvailability,
    createAvailabilityStore: createAvailabilityStore
  };
});
