(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalLevels = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var TIERS = ['introductory', 'intermediate', 'advanced'];
  var FILTERS = ['all'].concat(TIERS);

  function inferLevel(contest) {
    if (!contest || typeof contest !== 'object') return { tier: 'unknown', label: '', short: '' };
    var platform = String(contest.platform || '');
    var name = String(contest.name || '');
    var text = name + ' ' + String(contest.url || '');

    if (platform === 'Codeforces') {
      if (/div\.?\s*4\b/i.test(name) || /div\.?\s*3\b/i.test(name)) {
        return { tier: 'introductory', label: 'Div.3/4 · 入门', short: '入门' };
      }
      if (/div\.?\s*2\b/i.test(name)) {
        return { tier: 'intermediate', label: 'Div.2 · 进阶', short: '进阶' };
      }
      if (/div\.?\s*1\b/i.test(name)) {
        return { tier: 'advanced', label: 'Div.1 · 高阶', short: '高阶' };
      }
      if (/global round|code ton|codeton/i.test(name)) {
        return { tier: 'intermediate', label: 'Div.1+2 · 进阶', short: '进阶' };
      }
      return { tier: 'unknown', label: '', short: '' };
    }

    if (platform === 'AtCoder') {
      if (/agc\d*|ahc\d*|grand contest|heuristic contest/i.test(text)) {
        return { tier: 'advanced', label: 'AGC/AHC · 高阶', short: '高阶' };
      }
      if (/arc\d*|regular contest/i.test(text)) {
        return { tier: 'intermediate', label: 'ARC · 进阶', short: '进阶' };
      }
      if (/abc\d*|beginner contest/i.test(text)) {
        return { tier: 'introductory', label: 'ABC · 入门', short: '入门' };
      }
      if (/hhkb|jag|japan alumni/i.test(text)) {
        return { tier: 'advanced', label: '高阶', short: '高阶' };
      }
      return { tier: 'unknown', label: '', short: '' };
    }

    if (platform === 'LeetCode') {
      if (/weekly|biweekly/i.test(name)) {
        return { tier: 'intermediate', label: '周赛/双周赛 · 进阶', short: '进阶' };
      }
      return { tier: 'unknown', label: '', short: '' };
    }

    if (platform === 'luogu' || platform === 'NowCoder') {
      if (/入门|新手|div\.?\s*3|csp[-\s]?j/i.test(name)) {
        return { tier: 'introductory', label: '入门', short: '入门' };
      }
      if (/noi\b|wc\d|ctsc|国家集训队|省选/i.test(name)) {
        return { tier: 'advanced', label: '高阶', short: '高阶' };
      }
      if (/提高|noip|csp[-\s]?s|div\.?\s*2/i.test(name)) {
        return { tier: 'intermediate', label: '进阶', short: '进阶' };
      }
      if (/div\.?\s*1/i.test(name)) {
        return { tier: 'advanced', label: '高阶', short: '高阶' };
      }
      return { tier: 'unknown', label: '', short: '' };
    }

    return { tier: 'unknown', label: '', short: '' };
  }

  function matchesLevel(contest, filter) {
    if (!filter || filter === 'all') return true;
    if (TIERS.indexOf(filter) === -1) return true;
    return inferLevel(contest).tier === filter;
  }

  function filterByLevel(contests, filter) {
    return (contests || []).filter(function (contest) {
      return matchesLevel(contest, filter);
    });
  }

  // 根据 AI 备赛画像中的自由文本水平，给出建议的难度筛选档（启发式，仅供参考）
  function levelFromProfile(levelText) {
    if (typeof levelText !== 'string') return 'all';
    var text = levelText.trim().toLowerCase();
    if (!text) return 'all';
    if (/初学者|入门|新手|beginner|novice|newbie|零基础/.test(text)) return 'introductory';
    if (/高手|大师|expert|master|pro|advanced|竞赛选手|省队|国队/.test(text)) return 'advanced';
    if (/有经验|进阶|intermediate|experienced|熟练/.test(text)) return 'intermediate';
    return 'all';
  }

  function getLevelLabel(filter, lang) {
    var en = typeof lang === 'string' && lang.toLowerCase().indexOf('en') === 0;
    var labels = en
      ? { all: 'All levels', introductory: 'Introductory', intermediate: 'Intermediate', advanced: 'Advanced' }
      : { all: '全部难度', introductory: '入门', intermediate: '进阶', advanced: '高阶' };
    return labels[filter] || labels.all;
  }

  function getShortLabel(tier, lang) {
    var en = typeof lang === 'string' && lang.toLowerCase().indexOf('en') === 0;
    var labels = en
      ? { introductory: 'Intro', intermediate: 'Inter', advanced: 'Adv' }
      : { introductory: '入门', intermediate: '进阶', advanced: '高阶' };
    return labels[tier] || '';
  }

  return {
    TIERS: TIERS,
    FILTERS: FILTERS,
    inferLevel: inferLevel,
    matchesLevel: matchesLevel,
    filterByLevel: filterByLevel,
    levelFromProfile: levelFromProfile,
    getLevelLabel: getLevelLabel,
    getShortLabel: getShortLabel
  };
});
