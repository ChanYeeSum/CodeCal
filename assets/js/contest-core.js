(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var tz = (typeof window !== 'undefined' && window.CodeCalTimezone) ? window.CodeCalTimezone : null;
  var DAY_MS = 24 * 60 * 60 * 1000;
  var DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000;
  var DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

  // 统一时间解析：优先使用 timezone-core（支持 UTC ISO 8601 与 legacy naive 北京时间）
  function parseStart(value) {
    if (tz && tz.parseStart) {
      return tz.parseStart(value);
    }
    // 降级：无 timezone-core 时的兜底解析
    if (value instanceof Date) {
      return isNaN(value.getTime()) ? null : new Date(value.getTime());
    }
    if (typeof value === 'number' && isFinite(value)) {
      return new Date(value);
    }
    if (typeof value !== 'string') return null;
    var trimmed = value.trim();
    if (!trimmed) return null;
    var parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  function toTimestamp(value) {
    if (value === undefined || value === null) return Date.now();
    var date = parseStart(value);
    return date ? date.getTime() : null;
  }

  function getParts(value, timeZone) {
    var date = parseStart(value);
    if (!date) return null;
    var zone = timeZone || (tz ? tz.BEIJING_ZONE : 'Asia/Shanghai');
    if (tz && tz.getParts) {
      return tz.getParts(value, zone);
    }
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date);
    var map = {};
    parts.forEach(function (part) {
      map[part.type] = Number(part.value);
    });
    return {
      year: map.year, month: map.month, day: map.day,
      hour: map.hour, minute: map.minute, second: map.second
    };
  }

  function getDateKey(value, timeZone) {
    var p = getParts(value, timeZone);
    if (!p) return '';
    return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0');
  }

  /**
   * 把 "YYYY-MM-DD" 日期键转换为指定时区的午夜时间戳。
   * 若未传入 timeZone，默认按北京时间（保持与 legacy naive 数据兼容）。
   */
  function dateKeyToTimestamp(key, timeZone) {
    if (typeof key !== 'string') return null;
    var match = DATE_KEY_PATTERN.exec(key.trim());
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var zone = timeZone || (tz ? tz.BEIJING_ZONE : 'Asia/Shanghai');
    // 在目标时区构造午夜时间，再转回 UTC 时间戳
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(new Date(Date.UTC(year, month - 1, day, 12)));
    var map = {};
    parts.forEach(function (p) { map[p.type] = Number(p.value); });
    var localMidnight = new Date(
      map.year, map.month - 1, map.day, 0, 0, 0, 0
    );
    // 校验
    if (localMidnight.getFullYear() !== year || localMidnight.getMonth() !== month - 1 || localMidnight.getDate() !== day) {
      return null;
    }
    return localMidnight.getTime();
  }

  function diffDateKeys(targetKey, baseKey, timeZone) {
    var targetMatch = DATE_KEY_PATTERN.exec(targetKey || '');
    var baseMatch = DATE_KEY_PATTERN.exec(baseKey || '');
    if (!targetMatch || !baseMatch) return null;
    var targetMs = dateKeyToTimestamp(targetMatch[0], timeZone);
    var baseMs = dateKeyToTimestamp(baseMatch[0], timeZone);
    if (targetMs === null || baseMs === null) return null;
    return Math.round((targetMs - baseMs) / DAY_MS);
  }

  function parseDurationMs(duration) {
    var text = duration === undefined || duration === null ? '' : String(duration);
    var hours = text.match(/(\d+)\s*(?:小时|h(?:ours?)?)/i);
    var minutes = text.match(/(\d+)\s*(?:分钟|min(?:ute)?s?|m\b)/i);
    var ms = 0;
    if (hours) ms += Number(hours[1]) * 60 * 60 * 1000;
    if (minutes) ms += Number(minutes[1]) * 60 * 1000;
    return ms > 0 ? ms : DEFAULT_DURATION_MS;
  }

  function isEnglish(lang) {
    return typeof lang === 'string' && lang.toLowerCase().indexOf('en') === 0;
  }

  function formatDuration(duration, lang) {
    var totalMinutes = Math.round(parseDurationMs(duration) / 60000);
    var hours = Math.floor(totalMinutes / 60);
    var minutes = totalMinutes % 60;
    if (isEnglish(lang)) {
      var enParts = [];
      if (hours) enParts.push(hours + 'h');
      if (minutes) enParts.push(minutes + 'm');
      return enParts.join(' ') || '2h';
    }
    var zhParts = [];
    if (hours) zhParts.push(hours + ' 小时');
    if (minutes) zhParts.push(minutes + ' 分钟');
    return zhParts.join(' ') || '2 小时';
  }

  function getStatus(contest, now, timeZone) {
    var nowMs = toTimestamp(now);
    var start = contest && parseStart(contest.start_time);
    if (!start || nowMs === null) {
      return { kind: 'unknown', daysUntil: null, startMs: null, endMs: null };
    }
    var startMs = start.getTime();
    var endMs = startMs + parseDurationMs(contest.duration);
    if (nowMs >= startMs && nowMs < endMs) {
      return { kind: 'ongoing', daysUntil: 0, startMs: startMs, endMs: endMs };
    }
    if (nowMs >= endMs) {
      return { kind: 'ended', daysUntil: null, startMs: startMs, endMs: endMs };
    }
    var diff = diffDateKeys(getDateKey(startMs, timeZone), getDateKey(nowMs, timeZone), timeZone);
    var kind = 'upcoming';
    if (diff !== null && diff <= 0) kind = 'today';
    else if (diff === 1) kind = 'tomorrow';
    return { kind: kind, daysUntil: diff, startMs: startMs, endMs: endMs };
  }

  function getStatusLabel(status, lang) {
    var kind = status && status.kind;
    if (isEnglish(lang)) {
      if (kind === 'ongoing') return 'Ongoing';
      if (kind === 'today') return 'Today';
      if (kind === 'tomorrow') return 'Tomorrow';
      if (kind === 'ended') return 'Ended';
      if (kind === 'upcoming') return status.daysUntil ? 'In ' + status.daysUntil + ' days' : 'Upcoming';
      return '';
    }
    if (kind === 'ongoing') return '进行中';
    if (kind === 'today') return '今天';
    if (kind === 'tomorrow') return '明天';
    if (kind === 'ended') return '已结束';
    if (kind === 'upcoming') return status.daysUntil ? status.daysUntil + ' 天后' : '即将开始';
    return '';
  }

  function getCountdown(contest, now, lang, timeZone) {
    var nowMs = toTimestamp(now);
    var start = contest && parseStart(contest.start_time);
    if (!start || nowMs === null) return { kind: 'unknown', text: '' };
    var startMs = start.getTime();
    var endMs = startMs + parseDurationMs(contest.duration);
    var en = isEnglish(lang);
    if (nowMs >= endMs) return { kind: 'ended', text: en ? 'Ended' : '已结束' };
    if (nowMs >= startMs) return { kind: 'ongoing', text: en ? 'Live now' : '进行中' };
    var diff = startMs - nowMs;
    if (diff < 60000) {
      return { kind: 'imminent', text: en ? 'Starting soon' : '即将开始' };
    }
    var totalMinutes = Math.ceil(diff / 60000);
    if (totalMinutes < 60) {
      return { kind: 'imminent', text: en ? 'Starts in ' + totalMinutes + ' min' : totalMinutes + ' 分钟后开始' };
    }
    if (totalMinutes < 24 * 60) {
      var hours = Math.floor(totalMinutes / 60);
      var minutes = totalMinutes % 60;
      if (en) {
        return { kind: 'hours', text: 'Starts in ' + hours + 'h' + (minutes ? ' ' + minutes + 'm' : '') };
      }
      return { kind: 'hours', text: hours + ' 小时' + (minutes ? ' ' + minutes + ' 分钟' : '') + '后开始' };
    }
    var days = Math.floor(totalMinutes / (24 * 60));
    var remHours = Math.floor((totalMinutes % (24 * 60)) / 60);
    if (en) {
      return { kind: 'days', text: 'Starts in ' + days + 'd' + (remHours ? ' ' + remHours + 'h' : '') };
    }
    return { kind: 'days', text: days + ' 天' + (remHours ? ' ' + remHours + ' 小时' : '') + '后开始' };
  }

  function startMsOf(contest) {
    var date = contest && parseStart(contest.start_time);
    return date ? date.getTime() : null;
  }

  function compareByTime(a, b) {
    var aMs = startMsOf(a);
    var bMs = startMsOf(b);
    var safeA = aMs === null ? Infinity : aMs;
    var safeB = bMs === null ? Infinity : bMs;
    if (safeA !== safeB) return safeA - safeB;
    return String((a && a.name) || '').localeCompare(String((b && b.name) || ''));
  }

  function sortContests(contests, sortBy) {
    var list = (contests || []).slice();
    if (sortBy === 'name') {
      list.sort(function (a, b) {
        return String((a && a.name) || '').localeCompare(String((b && b.name) || '')) || compareByTime(a, b);
      });
    } else if (sortBy === 'platform') {
      list.sort(function (a, b) {
        return String((a && a.platform) || '').localeCompare(String((b && b.platform) || '')) || compareByTime(a, b);
      });
    } else if (sortBy === 'duration') {
      list.sort(function (a, b) {
        return parseDurationMs(b && b.duration) - parseDurationMs(a && a.duration) || compareByTime(a, b);
      });
    } else {
      list.sort(compareByTime);
    }
    return list;
  }

  function filterByDateRange(contests, options) {
    options = options || {};
    var preset = options.preset || 'all';
    var storage = (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null;
    var timeZone = options.timeZone || (tz ? tz.resolveTimeZone(tz.getMode(storage), null) : 'Asia/Shanghai');
    var nowMs = toTimestamp(options.now);
    if (nowMs === null) nowMs = Date.now();
    var list = (contests || []).filter(function (contest) {
      return contest && typeof contest === 'object';
    });
    var todayStart = dateKeyToTimestamp(getDateKey(nowMs, timeZone), timeZone);
    var fromMs = null;
    var toMs = null;
    var upperExclusive = null;

    if (preset === 'today') {
      fromMs = todayStart;
      upperExclusive = todayStart + DAY_MS;
    } else if (preset === 'week') {
      fromMs = todayStart;
      upperExclusive = todayStart + 7 * DAY_MS;
    } else if (preset === 'month') {
      fromMs = todayStart;
      upperExclusive = todayStart + 30 * DAY_MS;
    } else if (preset === 'custom') {
      fromMs = dateKeyToTimestamp(options.from, timeZone);
      toMs = dateKeyToTimestamp(options.to, timeZone);
      if (toMs !== null) toMs += DAY_MS - 1;
    }

    var filtered = list.filter(function (contest) {
      var startMs = startMsOf(contest);
      if (fromMs === null && toMs === null && upperExclusive === null) return true;
      if (startMs === null) return false;
      if (fromMs !== null && startMs < fromMs) return false;
      if (upperExclusive !== null && startMs >= upperExclusive) return false;
      if (toMs !== null && startMs > toMs) return false;
      return true;
    });
    return sortContests(filtered, 'time');
  }

  function filterContestsByRange(contests, rangeStart, rangeEnd) {
    var fromDate = rangeStart === undefined || rangeStart === null ? null : parseStart(rangeStart);
    var toDate = rangeEnd === undefined || rangeEnd === null ? null : parseStart(rangeEnd);
    var fromMs = fromDate ? fromDate.getTime() : null;
    var toMs = toDate ? toDate.getTime() : null;
    if (fromMs === null || toMs === null || fromMs >= toMs) return [];
    var filtered = (contests || []).filter(function (contest) {
      if (!contest || typeof contest !== 'object') return false;
      var startMs = startMsOf(contest);
      if (startMs === null) return false;
      var endMs = startMs + parseDurationMs(contest.duration);
      return startMs < toMs && endMs > fromMs;
    });
    return sortContests(filtered, 'time');
  }

  function filterContests(contests, options) {
    options = options || {};
    var storage = (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null;
    var timeZone = options.timeZone || (tz ? tz.resolveTimeZone(tz.getMode(storage), null) : 'Asia/Shanghai');
    var nowMs = toTimestamp(options.now);
    if (nowMs === null) nowMs = Date.now();
    var platform = options.platform || 'all';
    var query = String(options.query || '').trim().toLowerCase();
    var favoriteSet = {};
    if (options.onlyFavorites) {
      (options.favorites || []).forEach(function (url) {
        favoriteSet[url] = true;
      });
    }

    var list = (contests || []).filter(function (contest) {
      if (!contest || typeof contest !== 'object') return false;
      if (platform !== 'all' && contest.platform !== platform) return false;
      if (query) {
        var name = String(contest.name || '').toLowerCase();
        var platformName = String(contest.platform || '').toLowerCase();
        if (name.indexOf(query) === -1 && platformName.indexOf(query) === -1) return false;
      }
      if (options.onlyFavorites && !favoriteSet[contest.url]) return false;
      return true;
    });

    if (options.timeRange === 'ongoing') {
      list = list.filter(function (contest) {
        return getStatus(contest, nowMs, timeZone).kind === 'ongoing';
      });
    } else {
      list = filterByDateRange(list, {
        preset: options.timeRange || 'all',
        from: options.from,
        to: options.to,
        now: nowMs,
        timeZone: timeZone
      });
    }

    return sortContests(list, options.sortBy || 'time');
  }

  function getStats(contests, now, timeZone) {
    var nowMs = toTimestamp(now);
    if (nowMs === null) nowMs = Date.now();
    var storage = (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null;
    var zone = timeZone || (tz ? tz.resolveTimeZone(tz.getMode(storage), null) : 'Asia/Shanghai');
    var todayKey = getDateKey(nowMs, zone);
    var todayStart = dateKeyToTimestamp(todayKey, zone);
    var weekEnd = todayStart + 7 * DAY_MS;
    var stats = { total: 0, ongoing: 0, today: 0, next7Days: 0 };
    (contests || []).forEach(function (contest) {
      if (!contest || typeof contest !== 'object') return;
      stats.total++;
      var startMs = startMsOf(contest);
      var status = getStatus(contest, nowMs, zone);
      if (status.kind === 'ongoing') stats.ongoing++;
      if (startMs !== null && getDateKey(startMs, zone) === todayKey) stats.today++;
      if (startMs !== null && startMs >= todayStart && startMs < weekEnd && status.kind !== 'ended') {
        stats.next7Days++;
      }
    });
    return stats;
  }

  function escapeIcsText(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r\n/g, '\\n')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\n');
  }

  function formatIcsUtc(date) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return '';
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function normalizeReminderMinutes(value) {
    if (value === undefined || value === null || typeof value !== 'number') return null;
    if (!isFinite(value) || !Number.isInteger(value) || value < 0 || value > 10080) return null;
    return value;
  }

  function formatReminderTrigger(minutes) {
    if (minutes === 0) return 'PT0M';
    var days = Math.floor(minutes / 1440);
    var hours = Math.floor((minutes % 1440) / 60);
    var mins = minutes % 60;
    if (days && !hours && !mins) return '-P' + days + 'D';
    var timeParts = [];
    if (hours) timeParts.push(hours + 'H');
    if (mins) timeParts.push(mins + 'M');
    return '-P' + (days ? days + 'D' : '') + 'T' + timeParts.join('');
  }

  function buildUid(contest, index) {
    var raw = String((contest && contest.url) || '').trim();
    if (!raw) {
      raw = (contest && contest.platform ? contest.platform : 'contest') + '-' + index + '-' + (contest && contest.start_time);
    }
    return raw.replace(/[^a-zA-Z0-9]/g, '_') + '@codecal';
  }

  function buildIcs(contests, options) {
    options = options || {};
    var en = isEnglish(options.lang);
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//CodeCal//Contest Calendar 2.0//' + (en ? 'EN' : 'ZH-CN'),
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + String(options.calendarName || (en ? 'CodeCal Contests' : '编程竞赛日历')),
      'X-WR-TIMEZONE:Asia/Shanghai'
    ];
    var stamp = options.now !== undefined && options.now !== null
      ? formatIcsUtc(parseStart(options.now))
      : formatIcsUtc(new Date());
    if (!stamp) stamp = formatIcsUtc(new Date());
    var reminderMinutes = normalizeReminderMinutes(options.reminderMinutes);

    (contests || []).forEach(function (contest, index) {
      if (!contest || typeof contest !== 'object') return;
      var start = parseStart(contest.start_time);
      if (!start) return;
      var end = new Date(start.getTime() + parseDurationMs(contest.duration));
      var url = String(contest.url || '');
      var description = en
        ? 'Platform: ' + (contest.platform || '') + '\nContest link: ' + url
        : '平台：' + (contest.platform || '') + '\n比赛链接：' + url;
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + buildUid(contest, index));
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART:' + formatIcsUtc(start));
      lines.push('DTEND:' + formatIcsUtc(end));
      lines.push('SUMMARY:' + escapeIcsText(contest.name));
      lines.push('DESCRIPTION:' + escapeIcsText(description));
      if (url) lines.push('URL:' + url);
      if (reminderMinutes !== null) {
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('TRIGGER:' + formatReminderTrigger(reminderMinutes));
        lines.push('DESCRIPTION:' + escapeIcsText(en
          ? 'Contest reminder: ' + (contest.name || '')
          : '比赛提醒：' + (contest.name || '')));
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function buildGoogleCalendarUrl(contest, lang) {
    if (!contest || typeof contest !== 'object') return '';
    var start = parseStart(contest.start_time);
    if (!start) return '';
    var end = new Date(start.getTime() + parseDurationMs(contest.duration));
    var en = isEnglish(lang);
    var url = String(contest.url || '');
    var details = en
      ? 'Platform: ' + (contest.platform || '') + '\nContest link: ' + url
      : '平台：' + (contest.platform || '') + '\n比赛链接：' + url;
    var dates = formatIcsUtc(start) + '/' + formatIcsUtc(end);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + '&text=' + encodeURIComponent(String(contest.name || (en ? 'Contest' : '比赛')))
      + '&dates=' + dates
      + '&details=' + encodeURIComponent(details);
  }

  return {
    DAY_MS: DAY_MS,
    DEFAULT_DURATION_MS: DEFAULT_DURATION_MS,
    parseStart: parseStart,
    getParts: getParts,
    getDateKey: getDateKey,
    dateKeyToTimestamp: dateKeyToTimestamp,
    diffDateKeys: diffDateKeys,
    parseDurationMs: parseDurationMs,
    formatDuration: formatDuration,
    getStatus: getStatus,
    getStatusLabel: getStatusLabel,
    getCountdown: getCountdown,
    sortContests: sortContests,
    filterByDateRange: filterByDateRange,
    filterContestsByRange: filterContestsByRange,
    filterContests: filterContests,
    getStats: getStats,
    escapeIcsText: escapeIcsText,
    formatIcsUtc: formatIcsUtc,
    buildIcs: buildIcs,
    buildGoogleCalendarUrl: buildGoogleCalendarUrl
  };
});
