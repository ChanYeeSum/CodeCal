const assert = require('assert');
const core = require('../assets/js/contest-core.js');
const wb = require('../assets/js/workbench-core.js');

const NOW = '2026-01-01T00:00:00+08:00'; // Thursday
const NOW_MS = core.parseStart(NOW).getTime();

function c(name, start, duration, url, platform) {
  return { name, start_time: start, duration, url: url || ('https://example.com/' + name), platform: platform || 'Codeforces' };
}

const history = [
  { platform: 'Codeforces', start_time: new Date('2026-01-05T20:00:00+08:00'), durationMs: 7200000 },
  { platform: 'LeetCode', start_time: new Date('2026-01-06T09:00:00+08:00'), durationMs: 5400000 },
  { platform: 'Codeforces', start_time: new Date('2026-01-07T20:00:00+08:00'), durationMs: 7200000 },
  { platform: 'AtCoder', start_time: new Date('2026-01-10T10:00:00+08:00'), durationMs: 7200000 }
];

const journalEntries = {
  'https://example.com/contest-a': { status: 'attended', note: 'good', updatedAt: '2026-01-05' },
  'https://example.com/contest-b': { status: 'planned', note: '', updatedAt: '2026-01-06' },
  'https://example.com/contest-c': { status: 'skipped', note: 'busy', updatedAt: '2026-01-07' },
  'https://example.com/contest-d': { status: 'attended', note: '', updatedAt: '2026-01-08' }
};

const favorites = [
  'https://example.com/contest-a',
  'https://example.com/contest-b',
  'https://example.com/contest-e'
];

const contests = [
  c('Ongoing', '2025-12-31 23:00:00', '2小时0分钟', 'u-ongoing'),
  c('TodayA', '2026-01-01 09:00:00', '2小时0分钟', 'u-todayA'),
  c('NextWeek', '2026-01-08 10:00:00', '2小时0分钟', 'u-nextweek')
];

// ---- basic account stats ----
let acc = wb.analyzeAccount(history, journalEntries, favorites, contests, NOW_MS);
assert.strictEqual(acc.totalHistory, 4);
assert.strictEqual(acc.attended, 2);
assert.strictEqual(acc.planned, 1);
assert.strictEqual(acc.skipped, 1);
assert.strictEqual(acc.rate, 67); // 2 attended / 3 decided
assert.strictEqual(acc.favoriteCount, 3);
assert.ok(acc.avgDurationMs > 0);
assert.strictEqual(acc.stats.ongoing, 1);
assert.strictEqual(acc.stats.today, 1);

// ---- platform distribution ----
assert.deepStrictEqual(acc.platformDist, [
  ['Codeforces', 2, 120],
  ['AtCoder', 1, 120],
  ['LeetCode', 1, 90]
]);

// ---- most active hour ----
assert.ok(acc.hourPeak);
assert.strictEqual(acc.hourPeak.hour, '20');
assert.strictEqual(acc.hourPeak.count, 2);

// ---- weekday distribution ----
assert.ok(acc.weekdayDist['1'] >= 1); // 01-05 is Monday
assert.ok(acc.weekdayDist['6'] >= 1); // 01-10 is Saturday

// ---- empty / invalid input safety ----
assert.deepStrictEqual(wb.analyzeAccount(null, null, null, null, NOW_MS), {
  totalHistory: 0,
  attended: 0,
  planned: 0,
  skipped: 0,
  rate: 0,
  favoriteCount: 0,
  avgDurationMs: 0,
  platformDist: [],
  weekdayDist: { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 },
  hourPeak: null,
  stats: { total: 0, ongoing: 0, today: 0, next7Days: 0 }
});

// ---- no journal entries ----
acc = wb.analyzeAccount(history, {}, favorites, contests, NOW_MS);
assert.strictEqual(acc.attended, 0);
assert.strictEqual(acc.planned, 0);
assert.strictEqual(acc.skipped, 0);
assert.strictEqual(acc.rate, 0);

// ---- no history ----
acc = wb.analyzeAccount([], journalEntries, favorites, contests, NOW_MS);
assert.strictEqual(acc.totalHistory, 0);
assert.strictEqual(acc.avgDurationMs, 0);
assert.strictEqual(acc.platformDist.length, 0);
assert.strictEqual(acc.hourPeak, null);

console.log('workbench account tests passed');
