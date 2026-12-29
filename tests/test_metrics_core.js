const assert = require('assert');
const metrics = require('../assets/js/metrics-core.js');

function fakeStorage(initial) {
  const store = Object.assign({}, initial || {});
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
    dump() { return store; }
  };
}

// --- normalizeMetric ---
var m = metrics.normalizeMetric({ acCount: 5, rank: 100, timeSpentMinutes: 120 });
assert.strictEqual(m.acCount, 5);
assert.strictEqual(m.rank, 100);
assert.strictEqual(m.timeSpentMinutes, 120);

// null → zeros
var empty = metrics.normalizeMetric(null);
assert.strictEqual(empty.acCount, 0);
assert.strictEqual(empty.rank, 0);
assert.strictEqual(empty.timeSpentMinutes, 0);

// negative → clamp 0
var neg = metrics.normalizeMetric({ acCount: -1 });
assert.strictEqual(neg.acCount, 0);

// non-numeric → clamp 0
var bad = metrics.normalizeMetric({ acCount: 'abc' });
assert.strictEqual(bad.acCount, 0);

// max clamp
var big = metrics.normalizeMetric({ acCount: 99999, rank: 99999, timeSpentMinutes: 99999 });
assert.strictEqual(big.acCount, 500);
assert.strictEqual(big.rank, 99999);
assert.strictEqual(big.timeSpentMinutes, 1440);

// --- createMetricsStore ---
var storage = fakeStorage();
var store = metrics.createMetricsStore(storage);

assert.deepStrictEqual(store.list(), {});
assert.strictEqual(store.set('https://a.com', { acCount: 3, rank: 50 }), true);
var got = store.get('https://a.com');
assert.strictEqual(got.acCount, 3);
assert.strictEqual(got.rank, 50);

assert.ok(storage.dump()[metrics.STORAGE_KEY]);

// missing URL
assert.strictEqual(store.get('https://missing.com').acCount, 0);
assert.strictEqual(store.set('', {}), false);

store.remove('https://a.com');
assert.deepStrictEqual(store.list(), {});
assert.strictEqual(store.remove('https://a.com'), false);

// corrupt JSON
storage = fakeStorage({ [metrics.STORAGE_KEY]: '{bad' });
store = metrics.createMetricsStore(storage);
assert.deepStrictEqual(store.list(), {});

// --- getMetricsSummary ---
var entries = {
  'https://a.com': { acCount: 4, rank: 80, timeSpentMinutes: 120 },
  'https://b.com': { acCount: 2, rank: 200, timeSpentMinutes: 90 },
  'https://c.com': { acCount: 6, rank: 30, timeSpentMinutes: 180 }
};
var summary = metrics.getMetricsSummary(entries);
assert.strictEqual(summary.total, 3);
assert.strictEqual(summary.avgAc, 4); // (4+2+6)/3 = 4

// platformDist
var distEntries = {
  'https://a.com': { acCount: 4, platform: 'Codeforces' },
  'https://b.com': { acCount: 2, platform: 'LeetCode' },
  'https://c.com': { acCount: 6, platform: 'Codeforces' }
};
var dist = metrics.getMetricsSummary(distEntries).platformDist;
assert.strictEqual(dist.length, 2);
assert.strictEqual(dist[0][0], 'Codeforces');
assert.strictEqual(dist[0][1], 2);
assert.strictEqual(dist[1][0], 'LeetCode');
assert.strictEqual(dist[1][1], 1);

// empty
assert.deepStrictEqual(metrics.getMetricsSummary(null), { total: 0, avgAc: 0, platformDist: [], attendedCount: 0, rate: 0 });

// --- detectWeakPlatforms ---
var weakEntries = {
  'https://a.com': { acCount: 2, platform: 'Codeforces' },
  'https://b.com': { acCount: 1, platform: 'Codeforces' },
  'https://c.com': { acCount: 5, platform: 'LeetCode' },
  'https://d.com': { acCount: 6, platform: 'LeetCode' }
};
var weak = metrics.detectWeakPlatforms(weakEntries);
assert.strictEqual(weak.length, 1);
assert.strictEqual(weak[0].platform, 'Codeforces');
assert.ok(typeof weak[0].suggestion === 'string' && weak[0].suggestion.length > 0);

// no data
assert.deepStrictEqual(metrics.detectWeakPlatforms(null), []);

console.log('metrics core tests passed');
