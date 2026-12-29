const assert = require('assert');
const levels = require('../assets/js/contest-level.js');

function c(platform, name) {
  return { platform: platform, name: name };
}

// ---- Codeforces ----
assert.strictEqual(levels.inferLevel(c('Codeforces', 'Codeforces Round 900 (Div. 3)')).tier, 'introductory');
assert.strictEqual(levels.inferLevel(c('Codeforces', 'Codeforces Round 901 (Div. 4)')).tier, 'introductory');
assert.strictEqual(levels.inferLevel(c('Codeforces', 'Codeforces Round 902 (Div. 2)')).tier, 'intermediate');
assert.strictEqual(levels.inferLevel(c('Codeforces', 'Codeforces Round 903 (Div. 1)')).tier, 'advanced');
assert.strictEqual(levels.inferLevel(c('Codeforces', 'Codeforces Global Round 28')).tier, 'intermediate');
assert.strictEqual(levels.inferLevel(c('Codeforces', 'Codeforces Round 904')).tier, 'unknown');

// ---- AtCoder ----
assert.strictEqual(levels.inferLevel(c('AtCoder', 'AtCoder Beginner Contest 350')).tier, 'introductory');
assert.strictEqual(levels.inferLevel(c('AtCoder', 'AtCoder Regular Contest 180')).tier, 'intermediate');
assert.strictEqual(levels.inferLevel(c('AtCoder', 'AtCoder Grand Contest 70')).tier, 'advanced');
assert.strictEqual(levels.inferLevel(c('AtCoder', 'AtCoder Heuristic Contest 30')).tier, 'advanced');
assert.strictEqual(levels.inferLevel(c('AtCoder', 'HHKB2026')).tier, 'advanced');

// ---- LeetCode / luogu / NowCoder ----
assert.strictEqual(levels.inferLevel(c('LeetCode', 'Weekly Contest 420')).tier, 'intermediate');
assert.strictEqual(levels.inferLevel(c('LeetCode', 'Biweekly Contest 150')).tier, 'intermediate');
assert.strictEqual(levels.inferLevel(c('luogu', '【入门赛】新手练习赛')).tier, 'introductory');
assert.strictEqual(levels.inferLevel(c('luogu', 'CSP-J 模拟赛')).tier, 'introductory');
assert.strictEqual(levels.inferLevel(c('luogu', '洛谷月赛')).tier, 'unknown');
assert.strictEqual(levels.inferLevel(c('NowCoder', 'NOIP 提高组模拟赛')).tier, 'intermediate');
assert.strictEqual(levels.inferLevel(c('NowCoder', 'NOI online 选拔赛')).tier, 'advanced');
assert.strictEqual(levels.inferLevel(null).tier, 'unknown');

// ---- 筛选 ----
var list = [
  c('Codeforces', 'Codeforces Round 900 (Div. 3)'),
  c('Codeforces', 'Codeforces Round 902 (Div. 2)'),
  c('AtCoder', 'AtCoder Grand Contest 70'),
  c('LeetCode', 'Weekly Contest 420')
];
assert.strictEqual(levels.filterByLevel(list, 'all').length, 4);
assert.strictEqual(levels.filterByLevel(list, 'introductory').length, 1);
assert.strictEqual(levels.filterByLevel(list, 'intermediate').length, 2);
assert.strictEqual(levels.filterByLevel(list, 'advanced').length, 1);
assert.strictEqual(levels.matchesLevel(list[0], 'unknown_filter'), true);
assert.strictEqual(levels.filterByLevel(null, 'introductory').length, 0);

// ---- 画像映射 ----
assert.strictEqual(levels.levelFromProfile('初学者，想系统练习'), 'introductory');
assert.strictEqual(levels.levelFromProfile('Beginner'), 'introductory');
assert.strictEqual(levels.levelFromProfile('有经验，刷了300题'), 'intermediate');
assert.strictEqual(levels.levelFromProfile('高手 / expert'), 'advanced');
assert.strictEqual(levels.levelFromProfile('希望提升排名'), 'all');
assert.strictEqual(levels.levelFromProfile(null), 'all');

// ---- 文案 ----
assert.strictEqual(levels.getLevelLabel('introductory', 'en'), 'Introductory');
assert.strictEqual(levels.getShortLabel('advanced', 'zh'), '高阶');

console.log('test_contest_level.js passed');
