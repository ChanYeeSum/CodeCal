(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalAccounts = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var STORAGE_KEY = 'codecal_accounts_v1';
  var STALE_DAYS = 30;
  var HANDLE_RE = /^[A-Za-z0-9_]{1,32}$/;
  var MAX_NOTE_LENGTH = 500;
  // 平台展示顺序与中文名（与 contests.json 平台名对齐）
  var PLATFORMS = ['Codeforces', 'AtCoder', 'NowCoder', 'luogu', 'LeetCode'];
  var PLATFORM_LABELS = {
    'Codeforces': 'Codeforces',
    'AtCoder': 'AtCoder',
    'NowCoder': '牛客',
    'luogu': '洛谷',
    'LeetCode': 'LeetCode'
  };

  function platformLabel(platform) {
    return PLATFORM_LABELS[platform] || platform;
  }

  function normalizeHandle(handle) {
    if (typeof handle !== 'string') return '';
    var trimmed = handle.trim();
    if (!HANDLE_RE.test(trimmed)) return '';
    return trimmed;
  }

  function toInt(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback;
  }

  // 解析 Codeforces 官方 API user.info 响应（handle 不区分大小写时 API 返回 status=FAILED）
  function parseCodeforcesApi(data) {
    if (!data || typeof data !== 'object') return { ok: false, error: 'invalid_response' };
    if (data.status === 'FAILED') {
      var comment = typeof data.comment === 'string' ? data.comment : '';
      if (/user not found|doesn'?t exist|does not exist/i.test(comment)) {
        return { ok: false, error: 'user_not_found' };
      }
      return { ok: false, error: 'api_failed' };
    }
    var result = data.result;
    if (!result || !result[0] || typeof result[0] !== 'object') {
      return { ok: false, error: 'invalid_response' };
    }
    var user = result[0];
    var rank = user.rank !== undefined && user.rank !== null ? String(user.rank) : '';
    var rating = user.rating !== undefined && user.rating !== null ? String(user.rating) : '';
    return {
      ok: true,
      data: {
        rating: rating,
        rank: rank,
        maxRating: user.maxRating !== undefined && user.maxRating !== null ? String(user.maxRating) : '',
        participantName: typeof user.name === 'string' ? user.name : '',
        handle: user.handle !== undefined && user.handle !== null ? String(user.handle) : ''
      }
    };
  }

  // 手动粘贴解析：Codeforces rating 页文本形如 "Rating: 2100" / "rank: 512"
  function parseManualText(text) {
    if (typeof text !== 'string' || !text.trim()) {
      return { ok: false, error: 'empty_input' };
    }
    var ratingMatch = text.match(/rating[：:]\s*(\d+)/i);
    var rankMatch = text.match(/(?:rank|排名)[：:]\s*(\d+)/i);
    if (!ratingMatch && !rankMatch) {
      return { ok: false, error: 'unrecognized_format' };
    }
    var data = {};
    if (ratingMatch) data.rating = ratingMatch[1];
    if (rankMatch) data.rank = rankMatch[1];
    return { ok: true, data: data };
  }

  function normalizeEntry(platform, handle, data, source, updatedAt) {
    if (PLATFORMS.indexOf(platform) === -1) return null;
    if (typeof handle !== 'string' || !normalizeHandle(handle)) return null;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    var entry = {
      handle: handle.trim(),
      data: {},
      source: source === 'auto' ? 'auto' : 'manual',
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now()
    };
    ['rating', 'rank', 'maxRating', 'participantName'].forEach(function (field) {
      if (typeof data[field] === 'string' && data[field].trim()) {
        entry.data[field] = data[field].trim();
      }
    });
    if (typeof data.note === 'string') {
      entry.data.note = data.note.slice(0, MAX_NOTE_LENGTH);
    }
    return entry;
  }

  function createAccountStore(storage) {
    var store = {
      load: function () {
        try {
          var raw = storage.getItem(STORAGE_KEY);
          if (!raw) return { version: 1, accounts: {} };
          var parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { version: 1, accounts: {} };
          }
          var accounts = parsed.accounts && typeof parsed.accounts === 'object' && !Array.isArray(parsed.accounts)
            ? parsed.accounts : {};
          var clean = {};
          Object.keys(accounts).forEach(function (platform) {
            var entry = normalizeEntry(platform, accounts[platform] && accounts[platform].handle,
              accounts[platform] && accounts[platform].data,
              accounts[platform] && accounts[platform].source,
              accounts[platform] && accounts[platform].updatedAt);
            if (entry) clean[platform] = entry;
          });
          return { version: 1, accounts: clean };
        } catch (e) {
          return { version: 1, accounts: {} };
        }
      },
      save: function (state) {
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify(state || { version: 1, accounts: {} }));
          return true;
        } catch (e) {
          return false;
        }
      },
      clear: function () {
        try {
          storage.removeItem(STORAGE_KEY);
          return true;
        } catch (e) {
          return false;
        }
      }
    };
    return store;
  }

  function isStale(updatedAt, days) {
    if (typeof updatedAt !== 'number' || !isFinite(updatedAt)) return true;
    var threshold = (typeof days === 'number' && days > 0 ? days : STALE_DAYS) * 24 * 60 * 60 * 1000;
    return Date.now() - updatedAt > threshold;
  }

  function updatedAtText(updatedAt, lang) {
    if (typeof updatedAt !== 'number' || !isFinite(updatedAt)) return '';
    var days = Math.floor((Date.now() - updatedAt) / (24 * 60 * 60 * 1000));
    if (lang === 'en') {
      if (days <= 0) return 'updated today';
      if (days === 1) return 'updated 1 day ago';
      return 'updated ' + days + ' days ago';
    }
    if (days <= 0) return '今天更新';
    if (days === 1) return '1 天前更新';
    return days + ' 天前更新';
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    STALE_DAYS: STALE_DAYS,
    PLATFORMS: PLATFORMS,
    PLATFORM_LABELS: PLATFORM_LABELS,
    platformLabel: platformLabel,
    normalizeHandle: normalizeHandle,
    parseCodeforcesApi: parseCodeforcesApi,
    parseManualText: parseManualText,
    normalizeEntry: normalizeEntry,
    createAccountStore: createAccountStore,
    isStale: isStale,
    updatedAtText: updatedAtText
  };
});
