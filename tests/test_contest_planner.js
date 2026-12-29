const assert = require('assert');
const core = require('../assets/js/contest-core.js');
const planner = require('../assets/js/contest-planner.js');

function c(name, start, duration, url) {
  return { name, start_time: start, duration, url: url || ('https://example.com/' + name), platform: 'Codeforces' };
}

// A: 周一 09:00–11:00
const A = c('A', '2026-01-05 09:00:00', '2 小时');
// B: 周一 10:00–12:00（与 A 重叠）
const B = c('B', '2026-01-05 10:00:00', '2 小时');
// C: 周一 11:00–13:00（与 A 端点相接，不算冲突）
const C = c('C', '2026-01-05 11:00:00', '2 小时');
// E: 周一 08:00–12:00（包含 A 与 B）
const E = c('E', '2026-01-05 08:00:00', '4 小时');
// F: 周一 23:00 跨日到周二 01:00
const F = c('F', '2026-01-05 23:00:00', '2 小时');
// G: 周二 00:30–01:30（与 F 跨日重叠）
const G = c('G', '2026-01-06 00:30:00', '1 小时');
// H: 非法开始时间
const H = c('H', 'not-a-date', '2 小时');
// N: 非收藏比赛
const N = c('N', '2026-01-05 09:30:00', '2 小时');

// ---- getContestWindow ----
let w = planner.getContestWindow(A);
assert.ok(w && typeof w.startMs === 'number' && typeof w.endMs === 'number');
assert.strictEqual(w.endMs - w.startMs, 2 * 60 * 60 * 1000);
assert.strictEqual(planner.getContestWindow(H), null);
assert.strictEqual(planner.getContestWindow(null), null);
assert.strictEqual(planner.getContestWindow({}), null);

// ---- findFavoriteConflicts：重叠 ----
let conflicts = planner.findFavoriteConflicts([A, B], [A.url, B.url]);
assert.strictEqual(conflicts.length, 2);
assert.deepStrictEqual(conflicts.map(x => x.url).sort(), [A.url, B.url]);
const aRec = conflicts.find(x => x.url === A.url);
assert.strictEqual(aRec.conflicts.length, 1);
assert.strictEqual(aRec.conflicts[0].url, B.url);

// ---- 包含 ----
conflicts = planner.findFavoriteConflicts([A, E], [A.url, E.url]);
assert.strictEqual(conflicts.length, 2);
assert.ok(conflicts.find(x => x.url === A.url).conflicts.some(x => x.url === E.url));
assert.ok(conflicts.find(x => x.url === E.url).conflicts.some(x => x.url === A.url));

// ---- 端点相接不算冲突 ----
conflicts = planner.findFavoriteConflicts([A, C], [A.url, C.url]);
assert.deepStrictEqual(conflicts, []);

// ---- 跨日重叠 ----
conflicts = planner.findFavoriteConflicts([F, G], [F.url, G.url]);
assert.strictEqual(conflicts.length, 2);
assert.ok(conflicts.find(x => x.url === F.url).conflicts.some(x => x.url === G.url));

// ---- 非法时间跳过 ----
conflicts = planner.findFavoriteConflicts([A, H], [A.url, H.url]);
assert.deepStrictEqual(conflicts, []);

// ---- 非收藏不参与 ----
conflicts = planner.findFavoriteConflicts([A, N], [A.url]);
assert.deepStrictEqual(conflicts, []);
// N 是收藏、A 不是：只有 N 参与，且无冲突
conflicts = planner.findFavoriteConflicts([A, N], [N.url]);
assert.deepStrictEqual(conflicts, []);
// 两者都是收藏且重叠：各出一条
conflicts = planner.findFavoriteConflicts([A, N], [A.url, N.url]);
assert.strictEqual(conflicts.length, 2);

// ---- 同一 URL 不与自身比较 ----
conflicts = planner.findFavoriteConflicts([A, A], [A.url]);
assert.deepStrictEqual(conflicts, []);

// ---- 空输入安全 ----
assert.deepStrictEqual(planner.findFavoriteConflicts([], []), []);
assert.deepStrictEqual(planner.findFavoriteConflicts([A], []), []);

// ---- normalizeAvailability ----
const week = planner.normalizeAvailability({
  days: {
    monday: { start: '09:00', end: '12:00' },
    bogusday: { start: '09:00', end: '12:00' },
    tuesday: { start: '25:00', end: '12:00' },
    wednesday: { start: '12:00', end: '12:00' },
    thursday: { start: '12:00', end: '09:00' },
    friday: { start: '09:00', end: '23:59' }
  }
});
assert.deepStrictEqual(week, { days: { monday: { start: '09:00', end: '12:00' }, friday: { start: '09:00', end: '23:59' } } });
assert.strictEqual(planner.normalizeAvailability(null), null);
assert.strictEqual(planner.normalizeAvailability('x'), null);
assert.strictEqual(planner.normalizeAvailability({ days: {} }), null);
assert.strictEqual(planner.normalizeAvailability({ days: { monday: { start: '09:00' } } }), null);

// ---- assessAvailability ----
const availMon = { days: { monday: { start: '09:00', end: '12:00' } } };
assert.strictEqual(planner.assessAvailability(A, availMon), 'available');
// 恰好等于时段边界
assert.strictEqual(planner.assessAvailability(c('K', '2026-01-05 09:00:00', '3 小时'), availMon), 'available');
// 部分超出
assert.strictEqual(planner.assessAvailability(c('I', '2026-01-05 11:30:00', '1 小时'), availMon), 'unavailable');
// 时段之前
assert.strictEqual(planner.assessAvailability(c('J', '2026-01-05 08:00:00', '1 小时'), availMon), 'unavailable');
// 配置了但当天没有时段
assert.strictEqual(planner.assessAvailability(c('Tue', '2026-01-06 09:00:00', '1 小时'), availMon), 'unavailable');
// 未配置
assert.strictEqual(planner.assessAvailability(A, null), 'unknown');
assert.strictEqual(planner.assessAvailability(A, { days: {} }), 'unknown');
// 非法比赛
assert.strictEqual(planner.assessAvailability(H, availMon), 'unknown');

// ---- createAvailabilityStore ----
function fakeStorage(initial) {
  const store = Object.assign({}, initial || {});
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
    removeItem(key) { delete store[key]; },
    dump() { return store; }
  };
}
const KEY = 'codecal_availability_v1';

let storage = fakeStorage();
let store = planner.createAvailabilityStore(storage);
assert.strictEqual(store.load(), null);
store.save({ days: { monday: { start: '09:00', end: '12:00' } } });
assert.deepStrictEqual(store.load(), { days: { monday: { start: '09:00', end: '12:00' } } });
store.save({ days: { monday: { start: '25:00', end: '12:00' } } });
assert.strictEqual(store.load(), null);
store.clear();
assert.strictEqual(store.load(), null);

// 损坏 JSON 回退 null
storage = fakeStorage({ [KEY]: '{bad json' });
store = planner.createAvailabilityStore(storage);
assert.strictEqual(store.load(), null);

// 存储抛异常时内存可用
storage = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('denied'); }
};
store = planner.createAvailabilityStore(storage);
store.save({ days: { monday: { start: '09:00', end: '12:00' } } });
assert.deepStrictEqual(store.load(), { days: { monday: { start: '09:00', end: '12:00' } } });

// 无 storage 时内存可用
store = planner.createAvailabilityStore(null);
store.save({ days: { monday: { start: '09:00', end: '12:00' } } });
assert.deepStrictEqual(store.load(), { days: { monday: { start: '09:00', end: '12:00' } } });

console.log('contest planner tests passed');
