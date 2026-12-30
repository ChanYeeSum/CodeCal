const assert = require('assert');
const insights = require('../assets/js/calendar-insights.js');

const START = '2026-01-01T00:00:00+08:00';
const END = '2026-01-03T00:00:00+08:00';
const NOW = '2026-01-01T12:00:00+08:00';

function contest(name, start_time, duration, url) {
  return { platform: 'Codeforces', name, start_time, duration, url };
}

const CONTESTS = [
  contest('C1', '2026-01-01 20:00:00', '2小时0分钟', 'https://example.com/1'),
  contest('C2 Cross Midnight', '2026-01-01 23:00:00', '2小时0分钟', 'https://example.com/2'),
  contest('C3 Overlap', '2026-01-01 20:30:00', '1小时0分钟', 'https://example.com/3'),
  contest('C4 Next Day', '2026-01-02 01:00:00', '1小时0分钟', 'https://example.com/4'),
  contest('C5 Outside', '2026-01-03 10:00:00', '1小时0分钟', 'https://example.com/5'),
  contest('C6 Ends At Midnight', '2026-01-01 22:00:00', '2小时0分钟', 'https://example.com/6'),
  contest('Bad Time', 'not-a-date', '2小时0分钟', 'https://example.com/bad'),
  null
];

// --- 按日密度（北京时间自然日，按开赛日归属，半开区间） ---
const density = insights.buildDayDensity(CONTESTS, START, END);
assert.deepStrictEqual(density, [
  { dateKey: '2026-01-01', count: 4, level: 3 },
  { dateKey: '2026-01-02', count: 1, level: 1 }
]);
assert.deepStrictEqual(insights.buildDayDensity(CONTESTS, 'bad', END), []);
assert.deepStrictEqual(insights.buildDayDensity(CONTESTS, END, START), []);
assert.deepStrictEqual(insights.buildDayDensity(CONTESTS, undefined, END), []);

// 跨日比赛只计入开赛当天：2025-12-31 开赛、2026-01-01 00:00 结束的不计入范围内任何一天
const edge = insights.buildDayDensity(
  [contest('Edge', '2025-12-31 22:00:00', '2小时0分钟', 'https://example.com/edge')],
  START, END
);
assert.deepStrictEqual(edge, [
  { dateKey: '2026-01-01', count: 0, level: 0 },
  { dateKey: '2026-01-02', count: 0, level: 0 }
]);

// --- 最密集日与并列取最早 ---
assert.deepStrictEqual(insights.findBusiestDay(density), { dateKey: '2026-01-01', count: 4, level: 3 });
assert.deepStrictEqual(insights.findBusiestDay(edge), null);
assert.deepStrictEqual(insights.findBusiestDay([
  { dateKey: '2026-01-01', count: 2, level: 2 },
  { dateKey: '2026-01-02', count: 2, level: 2 }
]), { dateKey: '2026-01-01', count: 2, level: 2 });

// --- 当前视图汇总 ---
const summary = insights.summarizeRange(CONTESTS, NOW, START, END);
assert.strictEqual(summary.todayCount, 4);
assert.strictEqual(summary.total, 5);
assert.strictEqual(summary.busiestDay, '2026-01-01');
assert.strictEqual(summary.busiestCount, 4);
assert.strictEqual(summary.overlapCount, 4);
assert.strictEqual(summary.density.length, 2);

const empty = insights.summarizeRange([contest('Bad', 'bad', '2小时0分钟', 'https://example.com/bad')], NOW, START, END);
assert.strictEqual(empty.todayCount, 0);
assert.strictEqual(empty.total, 0);
assert.strictEqual(empty.busiestDay, null);
assert.strictEqual(empty.overlapCount, 0);

console.log('calendar insights tests passed');
