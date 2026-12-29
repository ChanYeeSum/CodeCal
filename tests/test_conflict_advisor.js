const assert = require('assert');
const advisor = require('../assets/js/conflict-advisor.js');

var A = {
  url: 'https://codeforces.com/contest/100',
  name: 'Codeforces Round 900 (Div. 2)',
  platform: 'Codeforces',
  start_time: '2026-01-05 20:00:00',
  duration: '2小时0分钟'
};
var B = {
  url: 'https://atcoder.jp/contests/abc350',
  name: 'AtCoder Beginner Contest 350',
  platform: 'AtCoder',
  start_time: '2026-01-05 20:30:00',
  duration: '1小时40分钟'
};
var availability = { days: { monday: { start: '19:00', end: '22:00' } } }; // 2026-01-05 是周一

// 基本重叠与评分（无额外偏好 → 仅时长 B 更短）
var d1 = advisor.compareConflictingContests(A, B, {});
assert.strictEqual(d1.overlapMinutes, 90);
assert.strictEqual(d1.winner, 'b');
assert.strictEqual(d1.scoreB > d1.scoreA, true);
assert.strictEqual(d1.a.startMs < d1.b.startMs, true);
assert.ok(d1.reasons.some(r => r.code === 'duration' && r.favors === 'b'));

// 可用时间：A 完整落入时段 20:00-22:00，B 到 22:10 超出 → 强偏向 A
var d2 = advisor.compareConflictingContests(A, B, { availability: availability });
assert.strictEqual(d2.a.availability, 'available');
assert.strictEqual(d2.b.availability, 'unavailable');
assert.strictEqual(d2.winner, 'a');
assert.ok(d2.reasons.some(r => r.code === 'availability' && r.favors === 'a'));

// 参赛记录：B 被跳过，A 计划参加 → 偏向 A
var d3 = advisor.compareConflictingContests(A, B, {
  journalEntries: {
    [A.url]: { status: 'planned' },
    [B.url]: { status: 'skipped' }
  }
});
assert.strictEqual(d3.winner, 'a');
assert.ok(d3.reasons.some(r => r.code === 'journal' && r.favors === 'a'));

// 平台偏好：偏好 AtCoder → B 得分增加
var d4 = advisor.compareConflictingContests(A, B, { preferredPlatforms: ['AtCoder'] });
assert.ok(d4.reasons.some(r => r.code === 'platform' && r.favors === 'b'));

// 平局：完全相同配置
var d5 = advisor.compareConflictingContests(A, A, {});
assert.strictEqual(d5.winner, 'tie');
assert.strictEqual(d5.scoreA, d5.scoreB);
assert.strictEqual(d5.overlapMinutes, 120);

// 边界：端点相接不重叠
var C = Object.assign({}, B, { start_time: '2026-01-05 22:00:00' });
var d6 = advisor.compareConflictingContests(A, C, {});
assert.strictEqual(d6.overlapMinutes, 0);

// 空输入
assert.strictEqual(advisor.compareConflictingContests(null, B, {}), null);
assert.strictEqual(advisor.compareConflictingContests(A, null, {}), null);

// 理由文案
assert.ok(advisor.describeFactor({ code: 'availability', favors: 'a' }, 'zh').includes('前者'));
assert.ok(advisor.describeFactor({ code: 'duration', favors: 'b' }, 'en').includes('Second'));
assert.ok(advisor.describeFactor({ code: 'journal', favors: 'a', detail: 'a_skipped' }, 'zh').includes('跳过'));

console.log('test_conflict_advisor.js passed');
