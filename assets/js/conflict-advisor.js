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
  root.CodeCalConflictAdvisor = api;
})(typeof window !== 'undefined' ? window : globalThis, function (core, planner) {
  'use strict';

  function summarize(contest, options) {
    options = options || {};
    var window = planner.getContestWindow(contest);
    var entries = options.journalEntries || {};
    var url = String((contest && contest.url) || '');
    var entry = entries[url];
    return {
      url: url,
      name: String((contest && contest.name) || url),
      platform: String((contest && contest.platform) || ''),
      startMs: window ? window.startMs : null,
      endMs: window ? window.endMs : null,
      durationMs: window ? window.endMs - window.startMs : core.parseDurationMs(contest && contest.duration),
      start_time: String((contest && contest.start_time) || ''),
      duration: String((contest && contest.duration) || ''),
      availability: options.availability ? planner.assessAvailability(contest, options.availability) : 'unknown',
      journalStatus: entry && typeof entry === 'object' ? String(entry.status || '') : ''
    };
  }

  function scoreAvailability(a, b) {
    var rank = { available: 2, unknown: 0, unavailable: -2 };
    var sa = rank[a.availability] || 0;
    var sb = rank[b.availability] || 0;
    if (sa === sb) return null;
    return {
      code: 'availability',
      favors: sa > sb ? 'a' : 'b',
      weight: 4,
      detail: sa > sb
        ? (a.availability === 'available' ? 'a_fits' : 'b_outside')
        : (b.availability === 'available' ? 'b_fits' : 'a_outside')
    };
  }

  function scoreJournal(a, b) {
    var rank = { planned: 3, attended: 2, skipped: -3 };
    var sa = rank[a.journalStatus] || 0;
    var sb = rank[b.journalStatus] || 0;
    if (sa === sb) return null;
    return {
      code: 'journal',
      favors: sa > sb ? 'a' : 'b',
      weight: 3,
      detail: sa > sb ? 'a_' + (a.journalStatus || 'none') : 'b_' + (b.journalStatus || 'none')
    };
  }

  function scoreDuration(a, b) {
    if (!a.durationMs || !b.durationMs || a.durationMs === b.durationMs) return null;
    return {
      code: 'duration',
      favors: a.durationMs < b.durationMs ? 'a' : 'b',
      weight: 1,
      detail: 'shorter'
    };
  }

  function scorePlatform(a, b, preferred) {
    if (!Array.isArray(preferred) || !preferred.length) return null;
    var pa = preferred.indexOf(a.platform) !== -1;
    var pb = preferred.indexOf(b.platform) !== -1;
    if (pa === pb) return null;
    return {
      code: 'platform',
      favors: pa ? 'a' : 'b',
      weight: 1,
      detail: 'preferred'
    };
  }

  function compareConflictingContests(contestA, contestB, options) {
    options = options || {};
    if (!contestA || !contestB) return null;
    var a = summarize(contestA, options);
    var b = summarize(contestB, options);
    var overlapMs = 0;
    if (a.startMs !== null && a.endMs !== null && b.startMs !== null && b.endMs !== null) {
      overlapMs = Math.max(0, Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs));
    }

    var factors = [];
    [scoreAvailability, scoreJournal].forEach(function (fn) {
      var f = fn(a, b, options);
      if (f) factors.push(f);
    });
    var dur = scoreDuration(a, b);
    if (dur) factors.push(dur);
    var plat = scorePlatform(a, b, options.preferredPlatforms);
    if (plat) factors.push(plat);

    var scoreA = 0;
    var scoreB = 0;
    factors.forEach(function (f) {
      if (f.favors === 'a') scoreA += f.weight;
      else scoreB += f.weight;
    });
    var winner = scoreA === scoreB ? 'tie' : (scoreA > scoreB ? 'a' : 'b');
    var reasons = factors.map(function (f) {
      return { code: f.code, favors: f.favors, detail: f.detail, weight: f.weight };
    });

    return {
      a: a,
      b: b,
      overlapMs: overlapMs,
      overlapMinutes: Math.round(overlapMs / 60000),
      scoreA: scoreA,
      scoreB: scoreB,
      winner: winner,
      reasons: reasons
    };
  }

  function describeFactor(factor, lang) {
    factor = factor || {};
    var detail = String(factor.detail || '');
    var en = typeof lang === 'string' && lang.toLowerCase().indexOf('en') === 0;
    var side = factor.favors === 'a' ? (en ? 'First' : '前者') : (en ? 'Second' : '后者');
    var texts = en
      ? {
          availability: side + ' fits your weekly availability',
          journal: detail.indexOf('skipped') !== -1
            ? side + ' is not marked as skipped'
            : side + ' is marked as ' + (detail.split('_')[1] || 'planned'),
          duration: side + ' is shorter, leaving more room',
          platform: side + ' is on your preferred platforms'
        }
      : {
          availability: side + '符合每周可参赛时间',
          journal: detail.indexOf('skipped') !== -1
            ? side + '未标记为跳过'
            : (detail.indexOf('planned') !== -1 ? side + '已计划参加'
              : (detail.indexOf('attended') !== -1 ? side + '已参加过' : side + '记录状态更优')),
          duration: side + '时长更短，留出更多空档',
          platform: side + '属于偏好平台'
        };
    return texts[factor.code] || '';
  }

  return {
    summarize: summarize,
    compareConflictingContests: compareConflictingContests,
    describeFactor: describeFactor
  };
});
