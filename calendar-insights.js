(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalInsights = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var core = (typeof module !== 'undefined' && module.exports)
    ? require('./contest-core.js')
    : root.CodeCalCore;

  function levelOf(count) {
    if (count >= 3) return 3;
    return count;
  }

  function parseRange(rangeStart, rangeEnd) {
    var fromDate = rangeStart === undefined || rangeStart === null ? null : core.parseStart(rangeStart);
    var toDate = rangeEnd === undefined || rangeEnd === null ? null : core.parseStart(rangeEnd);
    var fromMs = fromDate ? fromDate.getTime() : null;
    var toMs = toDate ? toDate.getTime() : null;
    if (fromMs === null || toMs === null || fromMs >= toMs) return null;
    return { fromMs: fromMs, toMs: toMs };
  }

  function dayStartMs(ms) {
    var key = core.getDateKey(ms);
    if (!key) return null;
    var date = core.parseStart(key + 'T00:00:00+08:00');
    return date ? date.getTime() : null;
  }

  function getContestWindow(contest) {
    if (!contest || typeof contest !== 'object') return null;
    var start = core.parseStart(contest.start_time);
    if (!start) return null;
    var startMs = start.getTime();
    return {
      key: contest.url || contest.name || '',
      startMs: startMs,
      endMs: startMs + core.parseDurationMs(contest.duration)
    };
  }

  function buildDayDensity(contests, rangeStart, rangeEnd) {
    var range = parseRange(rangeStart, rangeEnd);
    if (!range) return [];
    var counts = {};
    var dayMs = dayStartMs(range.fromMs);
    while (dayMs !== null && dayMs < range.toMs) {
      var key = core.getDateKey(dayMs);
      counts[key] = 0;
      dayMs += core.DAY_MS;
    }

    (contests || []).forEach(function (contest) {
      var window = getContestWindow(contest);
      if (!window) return;
      var overlapStart = Math.max(window.startMs, range.fromMs);
      var overlapEnd = Math.min(window.endMs, range.toMs);
      if (overlapStart >= overlapEnd) return;
      var current = dayStartMs(overlapStart);
      while (current !== null && current < overlapEnd) {
        var dayKey = core.getDateKey(current);
        if (Object.prototype.hasOwnProperty.call(counts, dayKey)) {
          counts[dayKey] += 1;
        }
        current += core.DAY_MS;
      }
    });

    return Object.keys(counts).sort().map(function (dayKey) {
      return { dateKey: dayKey, count: counts[dayKey], level: levelOf(counts[dayKey]) };
    });
  }

  function findBusiestDay(density) {
    var best = null;
    (density || []).forEach(function (item) {
      if (!item || item.count <= 0) return;
      if (!best || item.count > best.count) best = item;
    });
    return best;
  }

  function countOverlaps(contests, range) {
    var windows = (contests || []).map(getContestWindow).filter(function (window) {
      if (!window) return false;
      return !range || (window.startMs < range.toMs && window.endMs > range.fromMs);
    });
    windows.sort(function (a, b) {
      return a.startMs - b.startMs || a.endMs - b.endMs;
    });
    var active = [];
    var involved = {};
    windows.forEach(function (window, index) {
      var id = index + ':' + (window.key || 'contest');
      active = active.filter(function (item) {
        return item.window.endMs > window.startMs;
      });
      if (active.length > 0) {
        involved[id] = true;
        active.forEach(function (item) {
          involved[item.id] = true;
        });
      }
      active.push({ window: window, id: id });
    });
    return Object.keys(involved).length;
  }

  function summarizeRange(contests, now, rangeStart, rangeEnd) {
    var range = parseRange(rangeStart, rangeEnd);
    var density = range ? buildDayDensity(contests, rangeStart, rangeEnd) : [];
    var nowDate = core.parseStart(now);
    var todayStart = nowDate ? dayStartMs(nowDate.getTime()) : null;
    var todayCount = todayStart === null ? 0 : buildDayDensity(contests, todayStart, todayStart + core.DAY_MS)
      .reduce(function (sum, day) { return sum + day.count; }, 0);
    var busiest = findBusiestDay(density);
    var total = 0;
    (contests || []).forEach(function (contest) {
      var window = getContestWindow(contest);
      if (!window || !range) return;
      if (window.startMs < range.toMs && window.endMs > range.fromMs) total += 1;
    });
    return {
      todayCount: todayCount,
      total: total,
      busiestDay: busiest ? busiest.dateKey : null,
      busiestCount: busiest ? busiest.count : 0,
      overlapCount: countOverlaps(contests, range),
      density: density
    };
  }

  return {
    buildDayDensity: buildDayDensity,
    findBusiestDay: findBusiestDay,
    summarizeRange: summarizeRange
  };
});
