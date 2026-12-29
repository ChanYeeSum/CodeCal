const assert = require('assert');
const core = require('../assets/js/contest-core.js');

// 固定时间：2026-01-01 00:00:00 北京时间（UTC 2025-12-31 16:00）
const NOW = '2026-01-01T00:00:00+08:00';

function contest(overrides) {
  return Object.assign({
    platform: 'Codeforces',
    name: 'Sample Contest',
    start_time: '2026-01-01 20:00:00',
    duration: '2小时0分钟',
    url: 'https://example.com/contest/sample'
  }, overrides || {});
}

const ALL = [
  contest({ name: 'Ongoing Cup', start_time: '2025-12-31 23:00:00', url: 'https://example.com/1' }),
  contest({ name: 'Today Round', platform: 'AtCoder', start_time: '2026-01-01 20:00:00', url: 'https://example.com/2' }),
  contest({ name: 'Tomorrow Sprint', platform: 'LeetCode', start_time: '2026-01-02 09:30:00', duration: '1小时30分钟', url: 'https://example.com/3' }),
  contest({ name: 'Week End Special', start_time: '2026-01-07 23:59:59', url: 'https://example.com/4' }),
  contest({ name: 'Later Contest', platform: 'luogu', start_time: '2026-01-08 10:00:00', duration: '1小时0分钟', url: 'https://example.com/5' }),
  contest({ name: 'Day 8 Codeforces', start_time: '2026-01-09 10:00:00', url: 'https://example.com/6' }),
  contest({ name: 'Past Round', start_time: '2025-12-31 20:00:00', url: 'https://example.com/7' }),
  contest({ name: 'Bad Time', start_time: 'not-a-date', url: 'https://example.com/8' }),
  contest({ name: 'Month Edge', platform: 'NowCoder', start_time: '2026-01-30 23:00:00', url: 'https://example.com/9' }),
  contest({ name: 'Too Far', platform: 'AtCoder', start_time: '2026-02-01 10:00:00', url: 'https://example.com/10' })
];

function names(list) {
  return list.map(item => item.name);
}

// --- 时间与时长 ---
assert.strictEqual(core.parseStart('2026-01-01 20:00:00').toISOString(), '2026-01-01T12:00:00.000Z');
assert.strictEqual(core.getDateKey('2026-01-01 00:30:00'), '2026-01-01');
assert.strictEqual(core.getDateKey('2025-12-31 23:30:00'), '2025-12-31');
assert.strictEqual(core.diffDateKeys('2026-01-02', '2026-01-01'), 1);
assert.strictEqual(core.diffDateKeys('2025-12-31', '2026-01-01'), -1);

assert.strictEqual(core.parseDurationMs('2小时30分钟'), 150 * 60000);
assert.strictEqual(core.parseDurationMs('1h 30m'), 90 * 60000);
assert.strictEqual(core.parseDurationMs('2 hours 15 mins'), 135 * 60000);
assert.strictEqual(core.parseDurationMs('30分钟'), 30 * 60000);
assert.strictEqual(core.parseDurationMs('bad'), 120 * 60000);
assert.strictEqual(core.parseDurationMs(''), 120 * 60000);
assert.strictEqual(core.formatDuration('2小时0分钟', 'zh'), '2 小时');
assert.strictEqual(core.formatDuration('1小时30分钟', 'zh'), '1 小时 30 分钟');
assert.strictEqual(core.formatDuration('1小时30分钟', 'en'), '1h 30m');
assert.strictEqual(core.formatDuration('90分钟', 'en'), '1h 30m');
assert.strictEqual(core.formatDuration('30分钟', 'en'), '30m');

// --- 状态与倒计时 ---
assert.strictEqual(core.getStatus(ALL[0], NOW).kind, 'ongoing');
assert.strictEqual(core.getStatus(ALL[0], NOW).kind, 'ongoing');
let status = core.getStatus({ start_time: '2026-01-01 20:00:00', duration: '2小时0分钟' }, NOW);
assert.strictEqual(status.kind, 'today');
assert.strictEqual(core.getStatusLabel(status, 'zh'), '今天');
assert.strictEqual(core.getStatusLabel(status, 'en'), 'Today');
assert.strictEqual(core.getStatusLabel(core.getStatus({ start_time: '2026-01-02 09:00:00', duration: '2小时0分钟' }, NOW), 'zh'), '明天');
assert.strictEqual(core.getStatusLabel(core.getStatus(ALL[5], NOW), 'en'), 'In 8 days');
assert.strictEqual(core.getStatusLabel(core.getStatus(ALL[6], NOW), 'zh'), '已结束');
assert.strictEqual(core.getStatus({ start_time: 'bad', duration: '2小时0分钟' }, NOW).kind, 'unknown');

let countdown = core.getCountdown({ start_time: '2026-01-01 20:00:00', duration: '2小时0分钟' }, NOW, 'zh');
assert.strictEqual(countdown.kind, 'hours');
assert.strictEqual(countdown.text, '20 小时后开始');
assert.strictEqual(core.getCountdown({ start_time: '2026-01-01 20:00:00', duration: '2小时0分钟' }, NOW, 'en').text, 'Starts in 20h');
assert.strictEqual(core.getCountdown({ start_time: '2026-01-01 20:00:00', duration: '2小时0分钟' }, '2026-01-01T19:45:00+08:00', 'zh').text, '15 分钟后开始');
assert.strictEqual(core.getCountdown({ start_time: '2026-01-01 20:00:00', duration: '2小时0分钟' }, '2026-01-01T19:59:30+08:00', 'zh').text, '即将开始');
assert.strictEqual(core.getCountdown(ALL[2], NOW, 'zh').text, '1 天 9 小时后开始');
assert.strictEqual(core.getCountdown(ALL[2], NOW, 'en').text, 'Starts in 1d 9h');
assert.strictEqual(core.getCountdown(ALL[0], NOW, 'zh').text, '进行中');
assert.strictEqual(core.getCountdown(ALL[6], NOW, 'en').text, 'Ended');

// --- 统计 ---
let stats = core.getStats(ALL, NOW);
assert.strictEqual(stats.total, 10);
assert.strictEqual(stats.ongoing, 1);
assert.strictEqual(stats.today, 1);
assert.strictEqual(stats.next7Days, 3);

// --- 筛选、时间窗口与排序 ---
let list = core.filterContests(ALL, { timeRange: 'week', now: NOW });
assert.deepStrictEqual(names(list), ['Today Round', 'Tomorrow Sprint', 'Week End Special']);
list = core.filterContests(ALL, { timeRange: 'month', now: NOW });
assert.deepStrictEqual(names(list), ['Today Round', 'Tomorrow Sprint', 'Week End Special', 'Later Contest', 'Day 8 Codeforces', 'Month Edge']);
list = core.filterContests(ALL, { timeRange: 'ongoing', now: NOW });
assert.deepStrictEqual(names(list), ['Ongoing Cup']);
list = core.filterContests(ALL, { query: 'atcoder', now: NOW });
assert.deepStrictEqual(names(list), ['Today Round', 'Too Far']);
list = core.filterContests(ALL, { platform: 'Codeforces', query: 'codeforces', now: NOW });
assert.deepStrictEqual(names(list), ['Past Round', 'Ongoing Cup', 'Week End Special', 'Day 8 Codeforces', 'Bad Time']);
list = core.filterContests(ALL, { onlyFavorites: true, favorites: ['https://example.com/3', 'https://example.com/7', 'https://missing'], now: NOW });
assert.deepStrictEqual(names(list), ['Past Round', 'Tomorrow Sprint']);
list = core.filterContests(ALL, { onlyFavorites: true, favorites: [], now: NOW });
assert.deepStrictEqual(names(list), []);
list = core.filterContests(ALL, { now: NOW });
assert.strictEqual(list[list.length - 1].name, 'Bad Time');

assert.deepStrictEqual(names(core.sortContests([
  contest({ name: 'A', duration: '1小时0分钟' }),
  contest({ name: 'B', duration: '3小时0分钟' }),
  contest({ name: 'C', duration: '2小时0分钟' })
], 'duration')), ['B', 'C', 'A']);
assert.deepStrictEqual(names(core.sortContests([
  contest({ name: 'Zulu' }),
  contest({ name: 'Alpha' }),
  contest({ name: 'Mike' })
], 'name')), ['Alpha', 'Mike', 'Zulu']);
assert.strictEqual(core.sortContests(ALL, 'platform')[0].platform, 'AtCoder');

// --- 订阅页日期范围 ---
assert.deepStrictEqual(names(core.filterByDateRange(ALL, { preset: 'today', now: NOW })), ['Today Round']);
assert.deepStrictEqual(names(core.filterByDateRange(ALL, { preset: 'custom', from: '2026-01-01', to: '2026-01-02', now: NOW })), ['Today Round', 'Tomorrow Sprint']);
assert.deepStrictEqual(names(core.filterByDateRange(ALL, { preset: 'custom', from: '2026-01-02', to: '2026-01-01', now: NOW })), []);
assert.deepStrictEqual(names(core.filterByDateRange(ALL, { preset: 'custom', from: '2026-01-08', to: '2026-01-08', now: NOW })), ['Later Contest']);
assert.strictEqual(core.filterByDateRange(ALL, { preset: 'all', now: NOW }).length, 10);

// --- 日历视图范围过滤 ---
assert.deepStrictEqual(names(core.filterContestsByRange(
  ALL, '2026-01-01T00:00:00+08:00', '2026-01-02T00:00:00+08:00'
)), ['Ongoing Cup', 'Today Round']);
assert.deepStrictEqual(names(core.filterContestsByRange(
  ALL, Date.parse('2026-01-01T00:00:00+08:00'), new Date('2026-01-02T00:00:00+08:00')
)), ['Ongoing Cup', 'Today Round']);
assert.deepStrictEqual(names(core.filterContestsByRange(
  ALL, '2026-01-01T22:00:00+08:00', '2026-01-02T09:30:00+08:00'
)), []);
assert.deepStrictEqual(names(core.filterContestsByRange(
  ALL, '2026-01-30T00:00:00+08:00', '2026-01-31T00:00:00+08:00'
)), ['Month Edge']);
assert.deepStrictEqual(names(core.filterContestsByRange(ALL, 'bad', '2026-01-02T00:00:00+08:00')), []);
assert.deepStrictEqual(names(core.filterContestsByRange(ALL, '2026-01-02T00:00:00+08:00', '2026-01-01T00:00:00+08:00')), []);
assert.deepStrictEqual(names(core.filterContestsByRange([null, contest({ name: 'Bad', start_time: 'nope' })], NOW, '2026-02-01T00:00:00+08:00')), []);

// --- ICS ---
assert.strictEqual(core.escapeIcsText('a\\b;c,d\ne'), 'a\\\\b\\;c\\,d\\ne');
const icsContest = contest({ name: 'A,B;C', platform: 'NowCoder', start_time: '2026-01-01 20:00:00', duration: '2小时0分钟' });
let ics = core.buildIcs([icsContest, contest({ name: 'Bad', start_time: 'nope' })], {
  calendarName: '测试日历',
  lang: 'zh',
  now: new Date('2026-01-01T00:00:00Z')
});
assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
assert.ok(ics.includes('X-WR-CALNAME:测试日历'));
assert.ok(ics.includes('DTSTAMP:20260101T000000Z'));
assert.ok(ics.includes('DTSTART:20260101T120000Z'));
assert.ok(ics.includes('DTEND:20260101T140000Z'));
assert.ok(ics.includes('SUMMARY:A\\,B\\;C'));
assert.ok(ics.includes('DESCRIPTION:平台：NowCoder\\n比赛链接：https://example.com/contest/sample'));
assert.ok(ics.includes('UID:https___example_com_contest_sample@codecal'));
assert.strictEqual((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
assert.ok(!ics.includes('BEGIN:VALARM'));
const icsEn = core.buildIcs([icsContest], { lang: 'en', calendarName: 'My Cal', now: NOW });
assert.ok(icsEn.includes('DESCRIPTION:Platform: NowCoder\\nContest link: https://example.com/contest/sample'));
assert.ok(icsEn.includes('X-WR-CALNAME:My Cal'));
assert.ok(!icsEn.includes('BEGIN:VALARM'));

// --- ICS 提醒 ---
[
  [0, 'PT0M'],
  [10, '-PT10M'],
  [60, '-PT1H'],
  [90, '-PT1H30M'],
  [1440, '-P1D'],
  [10080, '-P7D']
].forEach(([minutes, trigger]) => {
  const out = core.buildIcs([icsContest], { lang: 'zh', now: NOW, reminderMinutes: minutes });
  assert.ok(out.includes(
    'BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:' + trigger
    + '\r\nDESCRIPTION:比赛提醒：A\\,B\\;C\r\nEND:VALARM\r\nEND:VEVENT'
  ), `reminder ${minutes} should render ${trigger}`);
});
assert.ok(core.buildIcs([icsContest], { lang: 'en', now: NOW, reminderMinutes: 10 })
  .includes('DESCRIPTION:Contest reminder: A\\,B\\;C'));
[undefined, null, -1, 1.5, 10081, '10', true, NaN, Infinity].forEach(value => {
  assert.ok(!core.buildIcs([icsContest], { now: NOW, reminderMinutes: value }).includes('BEGIN:VALARM'));
});
const multiReminder = core.buildIcs(
  [icsContest, contest({ name: 'Second', url: 'https://example.com/second' })],
  { now: NOW, reminderMinutes: 10 }
);
assert.strictEqual((multiReminder.match(/BEGIN:VALARM/g) || []).length, 2);
multiReminder.split('BEGIN:VEVENT').slice(1).forEach(block => {
  assert.strictEqual((block.match(/BEGIN:VALARM/g) || []).length, 1);
  assert.ok(block.indexOf('BEGIN:VALARM') < block.indexOf('END:VEVENT'));
});

// --- Google 日历链接 ---
const gurl = core.buildGoogleCalendarUrl(icsContest, 'zh');
const parsed = new URL(gurl);
assert.strictEqual(parsed.origin + parsed.pathname, 'https://calendar.google.com/calendar/render');
assert.strictEqual(parsed.searchParams.get('action'), 'TEMPLATE');
assert.strictEqual(parsed.searchParams.get('text'), 'A,B;C');
assert.strictEqual(parsed.searchParams.get('dates'), '20260101T120000Z/20260101T140000Z');
assert.ok(parsed.searchParams.get('details').includes('平台：NowCoder'));
const gurlEn = new URL(core.buildGoogleCalendarUrl(icsContest, 'en'));
assert.ok(gurlEn.searchParams.get('details').includes('Platform: NowCoder'));
assert.strictEqual(core.buildGoogleCalendarUrl({ start_time: 'bad' }, 'zh'), '');

console.log('contest core tests passed');
