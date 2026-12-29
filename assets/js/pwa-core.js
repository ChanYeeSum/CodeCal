(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalPwaCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var CACHE_PREFIX = 'codecal-pwa-';
  // 更改静态资源清单或缓存结构时递增版本号，让旧缓存随 SW 更新被清理。
  var CACHE_NAME = 'codecal-pwa-v3';
  var DEFAULT_ORIGIN = 'https://example.com/CodeCal/';

  var CDN_HOSTS = {
    'unpkg.com': true,
    'fonts.googleapis.com': true,
    'fonts.gstatic.com': true
  };
  var STATIC_EXT = /\.(?:css|js|png|svg|ico|woff2?|ttf|webp)$/i;
  var NETWORK_FIRST_EXT = /\.(?:html|json|ics|webmanifest)$/i;

  var APP_SHELL = [
    './index.html',
    './zh-CN/index.html',
    './zh-CN/workbench.html',
    './zh-CN/subscribe.html',
    './zh-CN/calendar-modern.html',
    './zh-CN/intro.html',
    './zh-CN/backup.html',
    './en/index.html',
    './en/workbench.html',
    './en/subscribe.html',
    './en/calendar-modern.html',
    './en/intro.html',
    './en/backup.html',
    './assets/js/contest-time.js',
    './assets/js/contest-favorites.js',
    './assets/js/contest-core.js',
    './assets/js/contest-planner.js',
    './assets/js/workbench-core.js',
    './assets/js/ai-assistant.js',
    './assets/js/main.js',
    './assets/js/pwa.js',
    './assets/js/pwa-core.js',
    './assets/css/pwa.css',
    './manifest.webmanifest',
    './assets/css/calendar.css',
    './assets/css/index.css',
    './assets/css/platform-tag.css',
    './assets/css/calendar-modern.css',
    './assets/css/platform-tag-modern.css',
    './assets/css/feeds.css',
    './assets/css/ai-assistant.css',
    './assets/js/backup-core.js',
    './assets/css/backup.css',
    './assets/js/subscribe-plans.js',
    './assets/js/timezone-core.js',
    './assets/js/timezone-ui.js',
    './assets/js/contest-level.js',
    './assets/js/conflict-advisor.js',
    './icons/icon.png',
    './icons/pwa-192.png',
    './icons/pwa-512.png',
    './contests.json'
  ];

  function toRequestInfo(input, origin) {
    var method = 'GET';
    var value = input;
    var headers = null;
    if (input && typeof input === 'object' && input.url !== undefined && input.url !== null) {
      method = String(input.method || 'GET').toUpperCase();
      value = input.url;
      headers = input.headers || null;
    }
    try {
      return {
        url: new URL(String(value), origin || DEFAULT_ORIGIN),
        method: method,
        headers: headers
      };
    } catch (e) {
      return null;
    }
  }

  function hasAuthorization(info) {
    var headers = info.headers;
    if (!headers) return false;
    if (typeof headers.get === 'function') {
      return Boolean(headers.get('authorization'));
    }
    return Boolean(headers.authorization || headers.Authorization);
  }

  function isCacheable(input, origin) {
    var info = toRequestInfo(input, origin);
    if (!info || info.method !== 'GET' || hasAuthorization(info)) return false;
    var url = info.url;
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    var path = url.pathname.toLowerCase();
    if (path.indexOf('/chat/completions') !== -1) return false;
    if (/(^|\/)config\.json$/.test(path)) return false;

    var baseOrigin;
    try {
      baseOrigin = new URL(origin || DEFAULT_ORIGIN).origin;
    } catch (e) {
      return false;
    }
    if (url.origin === baseOrigin) return true;
    if (!CDN_HOSTS[url.hostname]) return false;
    return STATIC_EXT.test(path) || (url.hostname === 'fonts.googleapis.com' && path.indexOf('/css') === 0);
  }

  function strategyFor(input, origin) {
    var info = toRequestInfo(input, origin);
    if (!info || !isCacheable(info, origin)) return 'network-only';
    var url = info.url;
    if (CDN_HOSTS[url.hostname]) return 'cache-first';
    var path = url.pathname.toLowerCase();
    if (NETWORK_FIRST_EXT.test(path) || path === '/' || path.slice(-1) === '/') {
      return 'network-first';
    }
    return STATIC_EXT.test(path) ? 'cache-first' : 'network-first';
  }

  function pruneCaches(keys, prefix, keep) {
    return (keys || []).filter(function (key) {
      return typeof key === 'string' && key.indexOf(prefix) === 0 && key !== keep;
    });
  }

  function isEnglish(lang) {
    return typeof lang === 'string' && lang.toLowerCase().indexOf('en') === 0;
  }

  function getOfflineMessage(lang) {
    return isEnglish(lang)
      ? 'Offline · Showing recently cached data'
      : '离线模式 · 正在显示最近缓存的数据';
  }

  function getUpdateMessage(lang) {
    return isEnglish(lang)
      ? 'A new version is available'
      : '发现新版本，刷新后生效';
  }

  return {
    CACHE_PREFIX: CACHE_PREFIX,
    CACHE_NAME: CACHE_NAME,
    APP_SHELL: APP_SHELL,
    CDN_HOSTS: CDN_HOSTS,
    isCacheable: isCacheable,
    strategyFor: strategyFor,
    pruneCaches: pruneCaches,
    getOfflineMessage: getOfflineMessage,
    getUpdateMessage: getUpdateMessage
  };
});
