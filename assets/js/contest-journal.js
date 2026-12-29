(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalJournal = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var STORAGE_KEY = 'codecal_journal_v1';
  var VERSION = 1;
  var VALID_STATUSES = ['planned', 'attended', 'skipped'];
  var MAX_NOTE_LEN = 500;

  function nowIso() {
    return new Date().toISOString();
  }

  function normalizeMetric(raw) {
    if (!raw || typeof raw !== 'object') return undefined;
    var acCount = parseInt(raw.acCount, 10);
    var rank = parseInt(raw.rank, 10);
    var timeSpentMinutes = parseInt(raw.timeSpentMinutes, 10);
    return {
      acCount: isNaN(acCount) || acCount < 0 ? 0 : Math.min(acCount, 500),
      rank: isNaN(rank) || rank < 0 ? 0 : Math.min(rank, 100000),
      timeSpentMinutes: isNaN(timeSpentMinutes) || timeSpentMinutes < 0 ? 0 : Math.min(timeSpentMinutes, 1440)
    };
  }

  function normalizeEntry(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var status = VALID_STATUSES.indexOf(raw.status) !== -1 ? raw.status : 'planned';
    var note = typeof raw.note === 'string' ? raw.note : '';
    if (note.length > MAX_NOTE_LEN) note = note.slice(0, MAX_NOTE_LEN);
    var updatedAt = typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : nowIso();
    var result = { status: status, note: note, updatedAt: updatedAt };
    var metric = normalizeMetric(raw.metric);
    if (metric) result.metric = metric;
    return result;
  }

  function normalizeState(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var entries = {};
    if (raw.entries && typeof raw.entries === 'object') {
      Object.keys(raw.entries).forEach(function (url) {
        if (typeof url === 'string' && url.trim()) {
          entries[url] = normalizeEntry(raw.entries[url]);
        }
      });
    }
    return { version: VERSION, entries: entries };
  }

  function createJournalStore(storage) {
    var memory = { version: VERSION, entries: {} };

    function read() {
      if (!storage) return JSON.parse(JSON.stringify(memory));
      try {
        var raw = storage.getItem(STORAGE_KEY);
        if (!raw) return JSON.parse(JSON.stringify(memory));
        return normalizeState(JSON.parse(raw));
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
      } catch (e) {
        // 存储不可用或已满时保留内存状态，不抛异常
      }
    }

    return {
      get: function (url) {
        if (typeof url !== 'string' || !url) return normalizeEntry({});
        var state = read();
        var entry = state.entries[url];
        return entry ? JSON.parse(JSON.stringify(entry)) : normalizeEntry({});
      },
      set: function (url, entry) {
        if (typeof url !== 'string' || !url) return false;
        var state = read();
        state.entries[url] = normalizeEntry(entry);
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

  function getSummary(entries) {
    entries = entries && typeof entries === 'object' ? entries : {};
    var planned = 0, attended = 0, skipped = 0;
    Object.keys(entries).forEach(function (url) {
      var entry = entries[url];
      if (!entry || typeof entry !== 'object') return;
      if (entry.status === 'planned') planned++;
      else if (entry.status === 'attended') attended++;
      else if (entry.status === 'skipped') skipped++;
    });
    var total = planned + attended + skipped;
    var rate = total === 0 ? 0 : Math.round((attended / total) * 10000) / 100;
    return {
      planned: planned,
      attended: attended,
      skipped: skipped,
      total: total,
      rate: rate
    };
  }

  var storage = null;
  try { storage = root.localStorage; } catch (e) {}
  var defaultStore = createJournalStore(storage);

  return {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    VALID_STATUSES: VALID_STATUSES,
    MAX_NOTE_LEN: MAX_NOTE_LEN,
    normalizeEntry: normalizeEntry,
    normalizeMetric: normalizeMetric,
    normalizeState: normalizeState,
    createJournalStore: createJournalStore,
    getSummary: getSummary,
    defaultStore: defaultStore
  };
});
