(function (root, factory) {
  var core, planner;
  if (typeof module !== 'undefined' && module.exports) {
    core = require('./contest-core.js');
    planner = require('./contest-planner.js');
  } else {
    core = root.CodeCalCore;
    planner = root.CodeCalPlanner;
  }
  var api = factory(core, planner);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalWorkbench = api;
})(typeof window !== 'undefined' ? window : globalThis, function (core, planner) {
  'use strict';

  function toNowMs(now) {
    if (now === undefined || now === null) return Date.now();
    var date = core.parseStart(now);
    return date ? date.getTime() : Date.now();
  }

  function valid(contest) {
    return contest && typeof contest === 'object' && core.parseStart(contest.start_time);
  }

  function sortByStart(list) {
    return list.slice().sort(function (a, b) {
      return core.parseStart(a.start_time) - core.parseStart(b.start_time);
    });
  }

  function getTodayFocus(contests, favorites, now) {
    var nowMs = toNowMs(now);
    var ongoing = [];
    var today = [];
    var todayKey = core.getDateKey(nowMs);
    (Array.isArray(contests) ? contests : []).forEach(function (contest) {
      if (!valid(contest)) return;
      var status = core.getStatus(contest, nowMs);
      if (status.kind === 'ongoing') ongoing.push(contest);
      else if (status.kind !== 'ended' && status.kind !== 'unknown' &&
        core.getDateKey(status.startMs) === todayKey) today.push(contest);
    });
    var conflictUrls = [];
    if (planner) {
      planner.findFavoriteConflicts(contests || [], favorites || []).forEach(function (item) {
        conflictUrls.push(item.url);
      });
    }
    return {
      ongoing: sortByStart(ongoing),
      today: sortByStart(today),
      conflictUrls: conflictUrls
    };
  }

  function msToDurationText(ms) {
    var minutes = Math.round(ms / 60000);
    var hours = Math.floor(minutes / 60);
    var mins = minutes % 60;
    if (hours && mins) return hours + '小时' + mins + '分钟';
    if (hours) return hours + '小时0分钟';
    return mins + '分钟';
  }

  function blockToContest(block) {
    var parts = core.getParts(block.startMs);
    if (!parts) return null;
    var start = parts.year + '-' + String(parts.month).padStart(2, '0') + '-' + String(parts.day).padStart(2, '0') +
      ' ' + String(parts.hour).padStart(2, '0') + ':' + String(parts.minute).padStart(2, '0') + ':00';
    return { start_time: start, duration: msToDurationText(block.endMs - block.startMs) };
  }

  function buildWeekTimeline(contests, favorites, now, availability) {
    var nowMs = toNowMs(now);
    var favSet = {};
    (Array.isArray(favorites) ? favorites : []).forEach(function (url) {
      if (typeof url === 'string') favSet[url] = true;
    });
    var todayStart = core.parseStart(core.getDateKey(nowMs) + ' 00:00:00');
    var fromMs = todayStart.getTime();
    var days = [];
    for (var i = 0; i < 7; i++) {
      days.push({ key: core.getDateKey(fromMs + i * core.DAY_MS), blocks: [] });
    }
    var indexByKey = {};
    days.forEach(function (day, i) { indexByKey[day.key] = i; });

    var items = [];
    (Array.isArray(contests) ? contests : []).forEach(function (contest) {
      if (!valid(contest)) return;
      var startMs = core.parseStart(contest.start_time).getTime();
      var endMs = startMs + core.parseDurationMs(contest.duration);
      var dayIndex = indexByKey[core.getDateKey(startMs)];
      if (dayIndex === undefined) return; // 超出 7 天窗口
      items.push({
        url: typeof contest.url === 'string' ? contest.url : '',
        name: String(contest.name || contest.url || ''),
        platform: String(contest.platform || ''),
        startMs: startMs,
        endMs: endMs,
        favorite: favSet[contest.url] === true,
        dayIndex: dayIndex
      });
    });
    items.sort(function (a, b) {
      return a.startMs - b.startMs || String(a.name).localeCompare(String(b.name));
    });
    items.forEach(function (item) {
      days[item.dayIndex].blocks.push(item);
    });

    // 可用时间匹配（未配置 availability 时不标注）
    if (availability) {
      var normalizedAvail = planner ? planner.normalizeAvailability(availability) : null;
      if (normalizedAvail) {
        items.forEach(function (item) {
          var contest = blockToContest(item);
          item.fit = contest ? (planner.assessAvailability(contest, availability) || 'unknown') : 'unknown';
        });
      }
    }

    // 收藏冲突对（半开区间）
    var conflicts = [];
    for (var x = 0; x < items.length; x++) {
      if (!items[x].favorite) continue;
      for (var y = x + 1; y < items.length; y++) {
        if (!items[y].favorite) continue;
        if (items[x].startMs < items[y].endMs && items[y].startMs < items[x].endMs) {
          conflicts.push({ a: items[x].url, b: items[y].url });
        }
      }
    }

    return {
      days: days,
      totalBlocks: items.length,
      conflicts: conflicts
    };
  }

  function analyzeProfile(contests, favorites, availability, now) {
    var nowMs = toNowMs(now);
    var favSet = {};
    (Array.isArray(favorites) ? favorites : []).forEach(function (url) {
      if (typeof url === 'string') favSet[url] = true;
    });
    var upcoming = (Array.isArray(contests) ? contests : []).filter(function (contest) {
      if (!valid(contest)) return false;
      var kind = core.getStatus(contest, nowMs).kind;
      return kind !== 'ended' && kind !== 'unknown';
    });

    var platformCount = {};
    upcoming.forEach(function (contest) {
      if (!favSet[contest.url]) return;
      var platform = String(contest.platform || '');
      platformCount[platform] = (platformCount[platform] || 0) + 1;
    });
    var platformDist = Object.keys(platformCount).map(function (platform) {
      return [platform, platformCount[platform]];
    }).sort(function (a, b) { return b[1] - a[1] || String(a[0]).localeCompare(String(b[0])); });

    var weekdayLoad = { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 };
    upcoming.forEach(function (contest) {
      var utc = Date.UTC.apply(null, (function (parts) {
        return [parts.year, parts.month - 1, parts.day];
      })(core.getParts(core.parseStart(contest.start_time))));
      weekdayLoad[String(new Date(utc).getUTCDay())] += 1;
    });

    var fit = { available: 0, unavailable: 0, unknown: 0 };
    var normalizedAvail = planner ? planner.normalizeAvailability(availability) : null;
    upcoming.forEach(function (contest) {
      if (!favSet[contest.url]) return;
      var verdict = normalizedAvail
        ? planner.assessAvailability(contest, availability)
        : 'unknown';
      fit[verdict] += 1;
    });

    var conflictCount = 0;
    var overlapMinutes = 0;
    if (planner) {
      var conflictItems = planner.findFavoriteConflicts(contests || [], favorites || []);
      conflictCount = 0;
      for (var i = 0; i < conflictItems.length; i++) {
        for (var j = i + 1; j < conflictItems.length; j++) {
          var a = conflictItems[i];
          var b = conflictItems[j];
          // 只统计互为冲突的对，避免重复计数
          var mutual = a.conflicts.some(function (other) { return other.url === b.url; });
          if (!mutual) continue;
          conflictCount += 1;
          var overlapMs = Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs);
          if (overlapMs > 0) overlapMinutes += Math.round(overlapMs / 60000);
        }
      }
    }

    return {
      platformDist: platformDist,
      weekdayLoad: weekdayLoad,
      availabilityFit: fit,
      conflictCount: conflictCount,
      overlapMinutes: overlapMinutes
    };
  }

  function normalizeHistory(raw) {
    if (!Array.isArray(raw)) return [];
    var seen = {};
    var result = [];
    raw.forEach(function (entry) {
      if (!entry || typeof entry !== 'object') return;
      var platform = String(entry.platform || '').trim();
      var start = core.parseStart(entry.start_time);
      if (!platform || !start) return;
      var duration = core.parseDurationMs(entry.duration);
      var key = platform + '|' + start.getTime();
      if (seen[key]) return;
      seen[key] = true;
      result.push({
        platform: platform,
        start_time: start,
        durationMs: duration
      });
    });
    return result;
  }

  function analyzeHistory(history) {
    var list = Array.isArray(history) ? history : [];
    var platformCount = {};
    var weekdayDist = { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 };
    var hourCount = {};
    var totalMs = 0;
    list.forEach(function (entry) {
      platformCount[entry.platform] = (platformCount[entry.platform] || 0) + 1;
      var parts = core.getParts(entry.start_time);
      if (parts) {
        var utc = Date.UTC(parts.year, parts.month - 1, parts.day);
        weekdayDist[String(new Date(utc).getUTCDay())] += 1;
        var hour = String(parts.hour);
        hourCount[hour] = (hourCount[hour] || 0) + 1;
      }
      totalMs += entry.durationMs || 0;
    });
    var platformDist = Object.keys(platformCount).map(function (platform) {
      return [platform, platformCount[platform]];
    }).sort(function (a, b) { return b[1] - a[1] || String(a[0]).localeCompare(String(b[0])); });
    var peakHour = '';
    var peakCount = 0;
    Object.keys(hourCount).forEach(function (hour) {
      if (hourCount[hour] > peakCount) { peakCount = hourCount[hour]; peakHour = hour; }
    });
    return {
      total: list.length,
      platformDist: platformDist,
      weekdayDist: weekdayDist,
      avgDurationMs: list.length ? Math.round(totalMs / list.length) : 0,
      hourPeak: peakHour ? { hour: peakHour, count: peakCount } : null
    };
  }

  function analyzeAccount(historyEntries, journalEntries, favorites, contests, now) {
    var nowMs = toNowMs(now);
    var history = Array.isArray(historyEntries) ? historyEntries : [];
    var entries = journalEntries || {};
    var favSet = {};
    (Array.isArray(favorites) ? favorites : []).forEach(function (url) {
      if (typeof url === 'string') favSet[url] = true;
    });

    // 来自日记的参赛状态统计
    var attended = 0, planned = 0, skipped = 0;
    Object.keys(entries).forEach(function (url) {
      var status = entries[url] && entries[url].status;
      if (status === 'attended') attended += 1;
      else if (status === 'planned') planned += 1;
      else if (status === 'skipped') skipped += 1;
    });
    var decided = planned + attended;
    var rate = decided > 0 ? Math.round(attended / decided * 100) : 0;

    // 来自历史的平台偏好与时长
    var platformCount = {};
    var platformDuration = {};
    history.forEach(function (entry) {
      var p = String(entry.platform || '');
      platformCount[p] = (platformCount[p] || 0) + 1;
      platformDuration[p] = (platformDuration[p] || 0) + (entry.durationMs || 0);
    });
    var platformDist = Object.keys(platformCount).map(function (p) {
      return [p, platformCount[p], platformDuration[p] > 0 ? Math.round(platformDuration[p] / platformCount[p] / 60000) : 0];
    }).sort(function (a, b) { return b[1] - a[1] || String(a[0]).localeCompare(String(b[0])); });

    // 最活跃时段（小时）
    var hourCount = {};
    history.forEach(function (entry) {
      var parts = core.getParts(entry.start_time);
      if (parts) {
        var hour = String(parts.hour);
        hourCount[hour] = (hourCount[hour] || 0) + 1;
      }
    });
    var peakHour = '', peakCount = 0;
    Object.keys(hourCount).forEach(function (h) {
      if (hourCount[h] > peakCount) { peakCount = hourCount[h]; peakHour = h; }
    });

    // 历史按星期分布
    var weekdayDist = { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 };
    history.forEach(function (entry) {
      var parts = core.getParts(entry.start_time);
      if (parts) {
        var utc = Date.UTC(parts.year, parts.month - 1, parts.day);
        weekdayDist[String(new Date(utc).getUTCDay())] += 1;
      }
    });

    // 平均时长
    var totalMs = 0;
    history.forEach(function (entry) { totalMs += entry.durationMs || 0; });
    var avgDurationMs = history.length ? Math.round(totalMs / history.length) : 0;

    var favoriteCount = Array.isArray(favorites) ? favorites.length : 0;
    var currentStats = core.getStats(Array.isArray(contests) ? contests : [], nowMs);

    return {
      totalHistory: history.length,
      attended: attended,
      planned: planned,
      skipped: skipped,
      rate: rate,
      favoriteCount: favoriteCount,
      avgDurationMs: avgDurationMs,
      platformDist: platformDist,
      weekdayDist: weekdayDist,
      hourPeak: peakHour ? { hour: peakHour, count: peakCount } : null,
      stats: currentStats
    };
  }

  return {
    getTodayFocus: getTodayFocus,
    buildWeekTimeline: buildWeekTimeline,
    analyzeProfile: analyzeProfile,
    normalizeHistory: normalizeHistory,
    analyzeHistory: analyzeHistory,
    analyzeAccount: analyzeAccount
  };
});
