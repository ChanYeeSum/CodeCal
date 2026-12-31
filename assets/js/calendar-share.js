(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalCalendarShare = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // 与日历页平台白名单保持一致（all + 五个平台）
  var SHARE_VIEWS = ['dayGridMonth', 'timeGridWeek', 'timeGridDay'];
  var SHARE_PLATFORMS = ['all', 'Codeforces', 'LeetCode', 'NowCoder', 'luogu', 'AtCoder'];
  var SHARE_PARAMS = ['view', 'date', 'platform'];
  var DEFAULT_VIEW = 'dayGridMonth';
  var DEFAULT_PLATFORM = 'all';
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function beijingDateKey(nowMs, timeZone) {
    try {
      return new Date(nowMs).toLocaleDateString('en-CA', { timeZone: timeZone || 'Asia/Shanghai' });
    } catch (e) {
      return '';
    }
  }

  function isRealDateKey(key) {
    if (typeof key !== 'string' || !DATE_RE.test(key)) return false;
    var parts = key.split('-');
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;
    // 用 UTC 构造再比对，避免时区漂移与浏览器解析差异
    var probe = new Date(Date.UTC(year, month - 1, day));
    return probe.getUTCFullYear() === year &&
      probe.getUTCMonth() === month - 1 &&
      probe.getUTCDate() === day;
  }

  function defaultState(options) {
    options = options || {};
    return {
      view: DEFAULT_VIEW,
      date: options.date || beijingDateKey(Date.now(), options.timeZone) || '',
      platform: DEFAULT_PLATFORM
    };
  }

  function parseState(search, options) {
    var params;
    try {
      params = search instanceof URLSearchParams ? search : new URLSearchParams(typeof search === 'string' ? search : '');
    } catch (e) {
      return defaultState(options);
    }
    var defaults = defaultState(options);
    var view = params.get('view');
    var date = params.get('date');
    var platform = params.get('platform');
    return {
      view: SHARE_VIEWS.indexOf(view) !== -1 ? view : defaults.view,
      date: isRealDateKey(date) ? date : defaults.date,
      platform: SHARE_PLATFORMS.indexOf(platform) !== -1 ? platform : defaults.platform
    };
  }

  function buildShareQuery(state) {
    var s = state || {};
    var parts = [];
    SHARE_PARAMS.forEach(function (name) {
      var value = s[name];
      if (typeof value === 'string' && value) {
        parts.push(name + '=' + encodeURIComponent(value));
      }
    });
    return parts.join('&');
  }

  function buildShareUrl(href, state) {
    var base;
    try {
      base = new URL(href, 'http://share.local/');
    } catch (e) {
      return href;
    }
    var query = new URLSearchParams(base.search);
    SHARE_PARAMS.forEach(function (name) {
      query.delete(name);
    });
    var s = state || {};
    SHARE_PARAMS.forEach(function (name) {
      if (typeof s[name] === 'string' && s[name]) {
        query.set(name, s[name]);
      }
    });
    base.search = query.toString();
    var url = base.toString();
    // 去掉构造时补上的假域名
    return url.replace(/^http:\/\/share\.local\//, '');
  }

  function viewState(calendar, platform, timeZone) {
    if (!calendar || !calendar.view || typeof calendar.view.type !== 'string') return null;
    var type = calendar.view.type;
    if (SHARE_VIEWS.indexOf(type) === -1) return null;
    var date;
    try {
      date = new Date(calendar.view.currentStart.getTime()).toLocaleDateString('en-CA', { timeZone: timeZone || 'Asia/Shanghai' });
    } catch (e) {
      return null;
    }
    if (!isRealDateKey(date)) return null;
    return {
      view: type,
      date: date,
      platform: SHARE_PLATFORMS.indexOf(platform) !== -1 ? platform : DEFAULT_PLATFORM
    };
  }

  return {
    SHARE_VIEWS: SHARE_VIEWS,
    SHARE_PLATFORMS: SHARE_PLATFORMS,
    SHARE_PARAMS: SHARE_PARAMS,
    DEFAULT_VIEW: DEFAULT_VIEW,
    DEFAULT_PLATFORM: DEFAULT_PLATFORM,
    defaultState: defaultState,
    parseState: parseState,
    buildShareQuery: buildShareQuery,
    buildShareUrl: buildShareUrl,
    viewState: viewState
  };
});
