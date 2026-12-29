const assert = require('assert');
const core = require('../contest-core.js');
const planner = require('../contest-planner.js');
const wb = require('../workbench-core.js');

const NOW = '2026-01-01T00:00:00+08:00'; // Thursday
const NOW_MS = core.parseStart(NOW).getTime();

function c(name, start, duration, url, platform) {
  return { name, start_time: start, duration, url: url || ('https://example.com/' + name), platform: platform || 'Codeforces' };
}

const ALL = [
  c('Ongoing', '2025-12-31 23:00:00', '2小时0分钟', 'u-ongoing'),
  c('TodayA', '2026-01-01 09:00:00', '2小时0分钟', 'u-todayA'),
  c('TodayB', '2026-01-01 20:00:00', '1小时30分钟', 'u-todayB', 'LeetCode'),
  c('Tomorrow', '2026-01-02 10:00:00', '2小时0分钟', 'u-tomorrow'),
  c('NextWeek', '2026-01-08 10:00:00', '2小时0分钟', 'u-nextweek'),
  c('Bad', 'not-a-date', '2小时0分钟', 'u-bad')
];

// ---- getTodayFocus ----
let focus = wb.getTodayFocus(ALL, ['u-todayA'], NOW_MS);
assert.strictEqual(focus.ongoing.length, 1);
assert.strictEqual(focus.ongoing[0].url, 'u-ongoing');
assert.strictEqual(focus.today.length, 2);
assert.strictEqual(focus.today[0].url, 'u-todayA'); // earlier first
assert.strictEqual(focus.today[1].url, 'u-todayB');
assert.deepStrictEqual(focus.conflictUrls, []);

// 收藏冲突出现在摘要里
const overlap = [
  c('X1', '2026-01-01 09:00:00', '4小时0分钟', 'u-x1'),
  c('X2', '2026-01-01 10:00:00', '2小时0分钟', 'u-x2')
];
focus = wb.getTodayFocus(overlap, ['u-x1', 'u-x2'], NOW_MS);
assert.ok(focus.conflictUrls.includes('u-x1'));
assert.ok(focus.conflictUrls.includes('u-x2'));
assert.strictEqual(focus.today.length, 2);

// 空 / 非法输入安全
assert.deepStrictEqual(wb.getTodayFocus([], [], NOW_MS), { ongoing: [], today: [], conflictUrls: [] });
assert.deepStrictEqual(wb.getTodayFocus(null, null, null), { ongoing: [], today: [], conflictUrls: [] });

// ---- buildWeekTimeline ----
const weekContests = [
  c('W1', '2026-01-01 09:00:00', '2小时0分钟', 'u-w1'),
  c('W2', '2026-01-01 10:30:00', '2小时0分钟', 'u-w2', 'AtCoder'),
  c('W3', '2026-01-03 09:00:00', '2小时0分钟', 'u-w3'),
  c('WNext', '2026-01-09 09:00:00', '2小时0分钟', 'u-wn') // 超出 7 天窗口
];
const timeline = wb.buildWeekTimeline(weekContests, ['u-w1', 'u-w2'], NOW_MS);
assert.strictEqual(timeline.days.length, 7);
assert.strictEqual(timeline.days[0].blocks.length, 2); // 第一天两场
assert.strictEqual(timeline.days[0].blocks[0].favorite, true);
assert.strictEqual(timeline.days[0].blocks[1].favorite, true);
assert.strictEqual(timeline.days[1].blocks.length, 0);
assert.strictEqual(timeline.days[2].blocks.length, 1); // 01-03
assert.strictEqual(timeline.totalBlocks, 3); // WNext 不在窗口内
assert.strictEqual(timeline.conflicts.length, 1); // W1-W2 一对冲突
const pair = timeline.conflicts.find(p => p.a === 'u-w1' && p.b === 'u-w2');
assert.ok(pair);

assert.deepStrictEqual(wb.buildWeekTimeline([], [], NOW_MS).days.length, 7);
assert.deepStrictEqual(wb.buildWeekTimeline(null, null, null).days.length, 7);

// ---- buildWeekTimeline: 可用时间 fit 标注 ----
const wTimeline = wb.buildWeekTimeline(weekContests, ['u-w1'], NOW_MS, { days: { thursday: { start: '08:00', end: '12:00' } } });
const wBlock = wTimeline.days[0].blocks.find(function (b) { return b.url === 'u-w1'; });
assert.strictEqual(wBlock.fit, 'available');
const wBlock2 = wTimeline.days[0].blocks.find(function (b) { return b.url === 'u-w2'; });
assert.strictEqual(wBlock2.fit, 'unavailable'); // 10:30 开始超出 12:00（2h 时长到 12:30）
const noFit = wb.buildWeekTimeline(weekContests, ['u-w1'], NOW_MS);
assert.strictEqual(noFit.days[0].blocks[0].fit, undefined);

// ---- analyzeProfile ----
const favContests = [
  c('F1', '2026-01-01 09:00:00', '2小时0分钟', 'u-f1', 'Codeforces'),
  c('F2', '2026-01-01 10:00:00', '3小时0分钟', 'u-f2', 'Codeforces'),
  c('F3', '2026-01-03 20:00:00', '2小时0分钟', 'u-f3', 'LeetCode')
];
const profile = wb.analyzeProfile(favContests, ['u-f1', 'u-f2', 'u-f3'], null, NOW_MS);
assert.deepStrictEqual(profile.platformDist, [['Codeforces', 2], ['LeetCode', 1]]);
assert.strictEqual(profile.conflictCount, 1); // F1/F2 时间重叠
assert.ok(profile.overlapMinutes > 0); // 1h 重叠
// 可用时间：周六 09:00-12:00；F1/F2 是周四（01-01）无时段 → unavailable，F3 周六 20:00 也不在 09-12 → unavailable
const avail = { days: { saturday: { start: '09:00', end: '12:00' } } };
const profile3 = wb.analyzeProfile(favContests, ['u-f1', 'u-f2', 'u-f3'], avail, NOW_MS);
assert.strictEqual(profile3.availabilityFit.available, 0);
assert.strictEqual(profile3.availabilityFit.unavailable, 3);
// 配了周四 08-12（F1 09-11 可用，F2 10-13 超出不可用）与周六 19-21（F3 20-22 超出不可用）
const avail2 = { days: { thursday: { start: '08:00', end: '12:00' }, saturday: { start: '19:00', end: '21:00' } } };
const profile4 = wb.analyzeProfile(favContests, ['u-f1', 'u-f2', 'u-f3'], avail2, NOW_MS);
assert.strictEqual(profile4.availabilityFit.available, 1);
assert.strictEqual(profile4.availabilityFit.unavailable, 2);
// 周六时段放宽到 19-23 后 F3 可用
const avail3 = { days: { thursday: { start: '08:00', end: '13:00' }, saturday: { start: '19:00', end: '23:00' } } };
const profile6 = wb.analyzeProfile(favContests, ['u-f1', 'u-f2', 'u-f3'], avail3, NOW_MS);
assert.strictEqual(profile6.availabilityFit.available, 3);
assert.strictEqual(profile6.availabilityFit.unknown, 0);
// 未配置可用时间 → unknown
const profile5 = wb.analyzeProfile(favContests, ['u-f1', 'u-f2', 'u-f3'], null, NOW_MS);
assert.strictEqual(profile5.availabilityFit.unknown, 3);

// ---- normalizeHistory / analyzeHistory ----
assert.deepStrictEqual(wb.normalizeHistory(null), []);
assert.deepStrictEqual(wb.normalizeHistory('x'), []);
const rawHistory = [
  { platform: 'Codeforces', start_time: '2026-01-05 20:00:00', duration: '2小时0分钟' },
  { platform: 'LeetCode', start_time: '2026-01-06 09:00:00', duration: '1小时30分钟' },
  { platform: 'bad', start_time: 'nope', duration: '2小时0分钟' },
  { platform: 'Codeforces', start_time: '2026-01-07 20:00:00' } // duration 缺省
];
const history = wb.normalizeHistory(rawHistory);
assert.strictEqual(history.length, 3); // 非法与缺 duration 的被剔除
const analysis = wb.analyzeHistory(history);
assert.strictEqual(analysis.total, 3);
assert.deepStrictEqual(analysis.platformDist, [['Codeforces', 2], ['LeetCode', 1]]);
assert.ok(analysis.avgDurationMs > 0);
assert.ok(analysis.weekdayDist['1'] >= 1); // 01-05 是周一
assert.ok('hourPeak' in analysis);

console.log('workbench core tests passed');
