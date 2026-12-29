const assert = require('assert');
const goals = require('../assets/js/goals-core.js');

function fakeStorage(initial) {
  const store = Object.assign({}, initial || {});
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
    dump() { return store; }
  };
}

// --- normalizeGoal ---
var g = goals.normalizeGoal({ title: 'Reach 1800', target: 1800, current: 1500, platform: 'Codeforces' });
assert.strictEqual(g.title, 'Reach 1800');
assert.strictEqual(g.target, 1800);
assert.strictEqual(g.current, 1500);
assert.strictEqual(g.platform, 'Codeforces');
assert.ok(g.id);
assert.ok(g.createdAt);

// null-safe
var empty = goals.normalizeGoal(null);
assert.strictEqual(empty.title, '');
assert.strictEqual(empty.target, 0);
assert.strictEqual(empty.current, 0);

// non-numeric clamp
var bad = goals.normalizeGoal({ target: 'abc', current: -5 });
assert.strictEqual(bad.target, 0);
assert.strictEqual(bad.current, 0);

// --- createGoalsStore ---
var storage = fakeStorage();
var store = goals.createGoalsStore(storage);

assert.deepStrictEqual(store.list(), []);

var added = store.add({ title: 'Solve 100 problems', target: 100, current: 30 });
assert.ok(added.id);
assert.strictEqual(store.list().length, 1);
assert.ok(storage.dump()[goals.STORAGE_KEY]);

var updated = store.update(added.id, { current: 50 });
assert.strictEqual(updated.current, 50);
assert.strictEqual(store.list()[0].current, 50);

assert.strictEqual(store.update('nonexistent', { current: 1 }), null);

assert.strictEqual(store.remove(added.id), true);
assert.strictEqual(store.remove(added.id), false);
assert.deepStrictEqual(store.list(), []);

// corrupt JSON
storage = fakeStorage({ [goals.STORAGE_KEY]: '{bad' });
store = goals.createGoalsStore(storage);
assert.deepStrictEqual(store.list(), []);

// --- computeProgress ---
assert.deepStrictEqual(goals.computeProgress(null), { percent: 0, achieved: false });
assert.deepStrictEqual(goals.computeProgress({ current: 0, target: 100 }), { percent: 0, achieved: false });
assert.deepStrictEqual(goals.computeProgress({ current: 100, target: 100 }), { percent: 100, achieved: true });
assert.deepStrictEqual(goals.computeProgress({ current: 150, target: 100 }), { percent: 100, achieved: true });
assert.deepStrictEqual(goals.computeProgress({ current: 50, target: 100 }), { percent: 50, achieved: false });

// target 0 edge
assert.deepStrictEqual(goals.computeProgress({ current: 5, target: 0 }), { percent: 0, achieved: false });

// --- summarizeGoals ---
var allGoals = [
  { id: '1', title: 'G1', target: 100, current: 50, updatedAt: new Date().toISOString() },
  { id: '2', title: 'G2', target: 100, current: 100, updatedAt: new Date().toISOString() },
  { id: 'G3', title: 'G3', target: 200, current: 0, updatedAt: new Date().toISOString() }
];
var s = goals.summarizeGoals(allGoals);
assert.strictEqual(s.total, 3);
assert.strictEqual(s.active, 2);
assert.strictEqual(s.achieved, 1);
assert.ok(s.thisWeek >= 0);

console.log('goals core tests passed');
