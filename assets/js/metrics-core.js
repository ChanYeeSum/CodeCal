(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalMetrics = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var STORAGE_KEY = 'codecal_metrics_v1';
  var VERSION = 1;
  var MAX_AC = 500;
  var MAX_RANK = 100000;
  var MAX_MINUTES = 1440;
  var WEAK_THRESHOLD = 0.6;
  var MIN_PLATFORM_COUNT = 2;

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

  function normalizeMetric(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var result = {
      acCount: clampInt(raw.acCount, 0, MAX_AC),
      rank: clampInt(raw.rank, 0, MAX_RANK),
      timeSpentMinutes: clampInt(raw.timeSpentMinutes, 0, MAX_MINUTES),
      platform: trimStr(raw.platform),
      contestName: trimStr(raw.contestName),
      updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : nowIso()
    };
    // Keep all-zero metrics (callers can check isMeaningfulMetric if needed)
    return result;
  }

  function isMeaningfulMetric(metric) {
    if (!metric || typeof metric !== 'object') return false;
    return (Number(metric.acCount) || 0) > 0 ||
           (Number(metric.rank) || 0) > 0 ||
           (Number(metric.timeSpentMinutes) || 0) > 0 ||
           !!trimStr(metric.platform) ||
           !!trimStr(metric.contestName);
  }

  function normalizeState(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var entries = {};
    if (raw.entries && typeof raw.entries === 'object') {
      Object.keys(raw.entries).forEach(function (url) {
        if (typeof url === 'string' && url.trim()) {
          var metric = normalizeMetric(raw.entries[url]);
          if (metric && isMeaningfulMetric(metric)) entries[url] = metric;
        }
      });
    }
    return { version: VERSION, entries: entries };
  }

  function createMetricsStore(storage) {
    var memory = { version: VERSION, entries: {} };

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
      } catch (e) { /* storage unavailable or full: keep memory state */ }
    }

    return {
      get: function (url) {
        if (typeof url !== 'string' || !url) return null;
        var state = read();
        var entry = state.entries[url];
        if (entry) return JSON.parse(JSON.stringify(entry));
        return normalizeMetric({});
      },
      set: function (url, metric) {
        if (typeof url !== 'string' || !url) return false;
        var state = read();
        var normalized = normalizeMetric(metric);
        if (!normalized || !isMeaningfulMetric(normalized)) return false;
        state.entries[url] = normalized;
        write(state);
        return true;
      },
      remove: function (url) {
        if (typeof url !== 'string' || !url) return false;
        var state = read();
        if (Object.prototype.hasOwnProperty.call(state.entries, url)) {
          delete state.entries[url];
          write(state);
          return true;
        }
        return false;
      },
      list: function () {
        var state = read();
        var result = {};
        Object.keys(state.entries).forEach(function (url) {
          result[url] = JSON.parse(JSON.stringify(state.entries[url]));
        });
        return result;
      },
      clear: function () {
        write({ version: VERSION, entries: {} });
      },
      load: function () { return read(); },
      save: function (state) { write(state); }
    };
  }

  function getMetricsSummary(entries) {
    entries = entries && typeof entries === 'object' ? entries : {};
    var keys = Object.keys(entries).filter(function (k) { return k; });
    if (!keys.length) {
      return { total: 0, avgAc: 0, platformDist: [], attendedCount: 0, rate: 0 };
    }
    var totalAc = 0;
    var attendedCount = 0;
    var platformCount = {};
    keys.forEach(function (url) {
      var e = entries[url];
      if (!e || typeof e !== 'object') return;
      var ac = Number(e.acCount) || 0;
      totalAc += ac;
      if ((Number(e.rank) || 0) > 0) attendedCount++;
      var platform = String(e.platform || '');
      if (platform) {
        platformCount[platform] = (platformCount[platform] || 0) + 1;
      }
    });
    var avgAc = totalAc > 0 ? Math.round(totalAc / keys.length) : 0;
    var platformDist = Object.keys(platformCount).map(function (p) {
      return [p, platformCount[p]];
    }).sort(function (a, b) {
      return b[1] - a[1] || String(a[0]).localeCompare(String(b[0]));
    });
    var rate = keys.length > 0 ? Math.round((attendedCount / keys.length) * 100) : 0;
    return { total: keys.length, avgAc: avgAc, platformDist: platformDist, attendedCount: attendedCount, rate: rate };
  }

  function detectWeakPlatforms(entries) {
    entries = entries && typeof entries === 'object' ? entries : {};
    var keys = Object.keys(entries).filter(function (k) { return k; });
    if (!keys.length) return [];

    var platformAc = {};
    var platformCount = {};
    keys.forEach(function (url) {
      var e = entries[url];
      if (!e || typeof e !== 'object') return;
      var platform = String(e.platform || '');
      if (!platform) return;
      platformCount[platform] = (platformCount[platform] || 0) + 1;
      platformAc[platform] = (platformAc[platform] || 0) + (Number(e.acCount) || 0);
    });

    var overallAvgAc = 0;
    keys.forEach(function (url) {
      var e = entries[url];
      if (e && typeof e === 'object') overallAvgAc += (Number(e.acCount) || 0);
    });
    overallAvgAc = overallAvgAc / keys.length;

    var weak = [];
    Object.keys(platformCount).forEach(function (platform) {
      var count = platformCount[platform];
      if (count < MIN_PLATFORM_COUNT) return;
      var avg = platformAc[platform] / count;
      if (avg < overallAvgAc * WEAK_THRESHOLD) {
        weak.push({
          platform: platform,
          avgAc: Math.round(avg),
          suggestion: 'Consider targeted practice on ' + platform + ' problems to improve your performance.'
        });
      }
    });
    weak.sort(function (a, b) { return a.avgAc - b.avgAc; });
    return weak;
  }

  var storage = null;
  try { storage = root.localStorage; } catch (e) {}
  var defaultStore = createMetricsStore(storage);

  return {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    MAX_AC: MAX_AC,
    MAX_RANK: MAX_RANK,
    MAX_MINUTES: MAX_MINUTES,
    normalizeMetric: normalizeMetric,
    normalizeState: normalizeState,
    isMeaningfulMetric: isMeaningfulMetric,
    createMetricsStore: createMetricsStore,
    getMetricsSummary: getMetricsSummary,
    detectWeakPlatforms: detectWeakPlatforms,
    defaultStore: defaultStore
  };
});
