(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalTimezone = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var STORAGE_KEY = 'codecal_timezone_v1';
  var BEIJING_ZONE = 'Asia/Shanghai';
  var BEIJING_OFFSET = '+08:00';
  var START_PATTERN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
  // ISO 8601 with optional seconds fraction and timezone (Z or +HH:MM / +HHMM)
  var ISO_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;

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

  function normalizeMode(mode) {
    return mode === 'local' ? 'local' : 'beijing';
  }

  function getMode(storage) {
    if (!storage) return 'beijing';
    var raw = safeGet(storage);
    if (raw === null) return 'beijing';
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return normalizeMode(parsed.mode);
      return normalizeMode(parsed);
    } catch (e) {
      return normalizeMode(raw);
    }
  }

  function setMode(storage, mode) {
    var normalized = normalizeMode(mode);
    if (storage && !safeSet(storage, JSON.stringify({ mode: normalized }))) {
      return { ok: false, mode: normalized };
    }
    return { ok: true, mode: normalized };
  }

  function localTimeZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || BEIJING_ZONE;
    } catch (e) {
      return BEIJING_ZONE;
    }
  }

  function resolveTimeZone(mode, localZone) {
    if (normalizeMode(mode) === 'local') {
      return localZone || localTimeZone() || BEIJING_ZONE;
    }
    return BEIJING_ZONE;
  }

  /**
   * 统一时间解析入口。返回 UTC 时间的 Date 对象，或 null。
   *
   * 支持输入：
   * 1. Date 对象 → 直接克隆
   * 2. number（时间戳）→ new Date(ts)
   * 3. ISO 8601 字符串（2027-01-24T20:00:00Z / ...+08:00）→ 按其自带时区解析为 UTC
   * 4. naive 字符串（2027-01-24 20:00:00）→ 向后兼容，按北京时间(+08:00)解析
   * 5. 其他 → new Date(trimmed) 交给浏览器解析
   */
  function parseStart(value) {
    if (value instanceof Date) {
      return isNaN(value.getTime()) ? null : new Date(value.getTime());
    }
    if (typeof value === 'number' && isFinite(value)) {
      return new Date(value);
    }
    if (typeof value !== 'string') return null;
    var trimmed = value.trim();
    if (!trimmed) return null;

    if (ISO_PATTERN.test(trimmed)) {
      var parsed = new Date(trimmed);
      return isNaN(parsed.getTime()) ? null : parsed;
    }

    if (START_PATTERN.test(trimmed)) {
      // 向后兼容：legacy naive 字符串按北京时间解析
      var parsed = new Date(trimmed.replace(' ', 'T') + BEIJING_OFFSET);
      return isNaN(parsed.getTime()) ? null : parsed;
    }

    var fallback = new Date(trimmed);
    return isNaN(fallback.getTime()) ? null : fallback;
  }

  function getParts(value, timeZone) {
    var date = parseStart(value);
    if (!date) return null;
    var zone = timeZone || BEIJING_ZONE;
    var parts;
    try {
      parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(date);
    } catch (e) {
      return null;
    }
    var map = {};
    parts.forEach(function (part) {
      map[part.type] = Number(part.value);
    });
    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour: map.hour,
      minute: map.minute,
      second: map.second
    };
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateTime(value, timeZone) {
    var p = getParts(value, timeZone);
    if (!p) return '';
    return p.year + '-' + pad(p.month) + '-' + pad(p.day) + ' ' + pad(p.hour) + ':' + pad(p.minute) + ':' + pad(p.second);
  }

  function formatDate(value, timeZone) {
    var p = getParts(value, timeZone);
    if (!p) return '';
    return p.year + '/' + pad(p.month) + '/' + pad(p.day);
  }

  function formatTime(value, timeZone) {
    var p = getParts(value, timeZone);
    if (!p) return '';
    return pad(p.hour) + ':' + pad(p.minute);
  }

  function getDateKey(value, timeZone) {
    var p = getParts(value, timeZone);
    if (!p) return '';
    return p.year + '-' + pad(p.month) + '-' + pad(p.day);
  }

  function formatOffsetLabel(timeZone, date) {
    var d = date === undefined ? new Date() : parseStart(date) || new Date();
    var zone = timeZone || BEIJING_ZONE;
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        timeZoneName: 'shortOffset'
      }).formatToParts(d);
      var name = parts.find(function (p) { return p.type === 'timeZoneName'; });
      if (name && /^GMT[+-]\d/.test(name.value)) {
        var match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name.value);
        if (match) {
          return 'UTC' + match[1] + pad(Number(match[2])) + ':' + pad(Number(match[3] || 0));
        }
        return 'UTC' + name.value.slice(3);
      }
      if (name) return name.value;
    } catch (e) {
      // 不支持 shortOffset 时返回空标签，不影响时间转换
    }
    return '';
  }

  function getDisplayLabel(mode, lang, localZone) {
    var tz = resolveTimeZone(mode, localZone);
    var offset = formatOffsetLabel(tz);
    var en = typeof lang === 'string' && lang.toLowerCase().indexOf('en') === 0;
    if (normalizeMode(mode) === 'local') {
      return en ? 'Local time (' + offset + ')' : '本地时间 (' + offset + ')';
    }
    return en ? 'Beijing time (UTC+8)' : '北京时间 (UTC+8)';
  }

  // 展示层入口：把原始赛程时间（UTC 字符串或 legacy naive 北京时间）格式化为当前所选时区的显示文本
  function formatDisplay(value, mode, localZone) {
    return formatDateTime(value, resolveTimeZone(mode, localZone));
  }

  function formatDisplayTime(value, mode, localZone) {
    return formatTime(value, resolveTimeZone(mode, localZone));
  }

  function formatDisplayDate(value, mode, localZone) {
    return formatDate(value, resolveTimeZone(mode, localZone));
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    BEIJING_ZONE: BEIJING_ZONE,
    getMode: getMode,
    setMode: setMode,
    normalizeMode: normalizeMode,
    localTimeZone: localTimeZone,
    resolveTimeZone: resolveTimeZone,
    parseStart: parseStart,
    getParts: getParts,
    formatDateTime: formatDateTime,
    formatDate: formatDate,
    formatTime: formatTime,
    getDateKey: getDateKey,
    formatOffsetLabel: formatOffsetLabel,
    getDisplayLabel: getDisplayLabel,
    formatDisplay: formatDisplay,
    formatDisplayTime: formatDisplayTime,
    formatDisplayDate: formatDisplayDate
  };
});
