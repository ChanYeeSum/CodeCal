const assert = require('assert');
const journal = require('../assets/js/contest-journal.js');

function fakeStorage(initial) {
  const store = Object.assign({}, initial || {});
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
    dump() { return store; }
  };
}

// --- normalizeEntry ---
var defaultEntry = journal.normalizeEntry({});
assert.strictEqual(defaultEntry.status, 'planned');
assert.strictEqual(defaultEntry.note, '');
assert.ok(typeof defaultEntry.updatedAt === 'string' && defaultEntry.updatedAt.length > 0);

var nullEntry = journal.normalizeEntry(null);
assert.strictEqual(nullEntry.status, 'planned');
assert.strictEqual(nullEntry.note, '');
assert.ok(typeof nullEntry.updatedAt === 'string' && nullEntry.updatedAt.length > 0);

var undefEntry = journal.normalizeEntry(undefined);
assert.strictEqual(undefEntry.status, 'planned');
assert.strictEqual(undefEntry.note, '');
assert.ok(typeof undefEntry.updatedAt === 'string' && undefEntry.updatedAt.length > 0);

assert.deepStrictEqual(journal.normalizeEntry({ status: 'attended', note: '做得不错', updatedAt: '2026-01-01T00:00:00.000Z' }), {
  status: 'attended', note: '做得不错', updatedAt: '2026-01-01T00:00:00.000Z'
});

// 非法状态回退 planned
assert.strictEqual(journal.normalizeEntry({ status: 'unknown' }).status, 'planned');
assert.strictEqual(journal.normalizeEntry({ status: '' }).status, 'planned');
assert.strictEqual(journal.normalizeEntry({ status: 'attended' }).status, 'attended');
assert.strictEqual(journal.normalizeEntry({ status: 'skipped' }).status, 'skipped');

// 笔记长度上限
var longNote = 'x'.repeat(1000);
var entry = journal.normalizeEntry({ note: longNote });
assert.strictEqual(entry.note.length, journal.MAX_NOTE_LEN);
assert.ok(entry.note.indexOf('x'.repeat(journal.MAX_NOTE_LEN)) === 0);

// --- createJournalStore ---
var storage = fakeStorage();
var store = journal.createJournalStore(storage);

// 空存储
assert.deepStrictEqual(store.list(), {});

// 设置与获取
assert.strictEqual(store.set('https://a.com', { status: 'attended', note: '好题' }), true);
var got = store.get('https://a.com');
assert.strictEqual(got.status, 'attended');
assert.strictEqual(got.note, '好题');
assert.ok(got.updatedAt);

// 持久化
assert.ok(storage.dump()[journal.STORAGE_KEY]);

// 获取不存在的 URL
var empty = store.get('https://missing.com');
assert.strictEqual(empty.status, 'planned');
assert.strictEqual(empty.note, '');

// 非法 URL
assert.strictEqual(store.set('', { status: 'attended' }), false);
assert.strictEqual(store.set(null, { status: 'attended' }), false);
assert.strictEqual(store.remove(''), false);

// 移除
assert.strictEqual(store.remove('https://a.com'), true);
assert.deepStrictEqual(store.list(), {});
assert.strictEqual(store.remove('https://a.com'), false);

// 损坏 JSON 回退为空
storage = fakeStorage({ [journal.STORAGE_KEY]: '{bad json' });
store = journal.createJournalStore(storage);
assert.deepStrictEqual(store.list(), {});

// 存储值包含非法条目
storage = fakeStorage({ [journal.STORAGE_KEY]: JSON.stringify({ version: 1, entries: { 'https://a.com': { status: 'bad', note: '', updatedAt: '' }, '': { status: 'attended', note: '', updatedAt: '' } } }) });
store = journal.createJournalStore(storage);
var list = store.list();
assert.strictEqual(Object.keys(list).length, 1);
assert.strictEqual(list['https://a.com'].status, 'planned'); // 非法状态回退

// 存储抛异常时仍可在内存中工作
storage = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('denied'); }
};
store = journal.createJournalStore(storage);
assert.strictEqual(store.set('https://c.com', { status: 'skipped' }), true);
assert.strictEqual(store.get('https://c.com').status, 'skipped');
assert.deepStrictEqual(Object.keys(store.list()).length, 1);

// clear
storage = fakeStorage();
store = journal.createJournalStore(storage);
store.set('https://a.com', { status: 'planned', note: 'x' });
store.clear();
assert.deepStrictEqual(store.list(), {});

// defaultStore 可用（localStorage 存在时）
assert.ok(journal.defaultStore);
assert.strictEqual(typeof journal.defaultStore.list, 'function');

// --- getSummary ---
assert.deepStrictEqual(journal.getSummary(null), { planned: 0, attended: 0, skipped: 0, total: 0, rate: 0 });
assert.deepStrictEqual(journal.getSummary(undefined), { planned: 0, attended: 0, skipped: 0, total: 0, rate: 0 });
assert.deepStrictEqual(journal.getSummary({}), { planned: 0, attended: 0, skipped: 0, total: 0, rate: 0 });

var entries = {
  'https://a.com': { status: 'planned', note: '', updatedAt: '2026-01-01T00:00:00.000Z' },
  'https://b.com': { status: 'attended', note: '', updatedAt: '2026-01-01T00:00:00.000Z' },
  'https://c.com': { status: 'attended', note: '', updatedAt: '2026-01-01T00:00:00.000Z' },
  'https://d.com': { status: 'skipped', note: '', updatedAt: '2026-01-01T00:00:00.000Z' }
};
var summary = journal.getSummary(entries);
assert.strictEqual(summary.planned, 1);
assert.strictEqual(summary.attended, 2);
assert.strictEqual(summary.skipped, 1);
assert.strictEqual(summary.total, 4);
assert.strictEqual(summary.rate, 50); // 2/4 = 50%

// 空计划参加率为 0，不除零
assert.strictEqual(journal.getSummary({}).rate, 0);

// 全部参加，率为 100
assert.strictEqual(journal.getSummary({
  'https://a.com': { status: 'attended', note: '', updatedAt: '' }
}).rate, 100);

// 非法条目被忽略
assert.deepStrictEqual(journal.getSummary({
  'https://a.com': null,
  'https://b.com': { status: 'attended', note: '', updatedAt: '' }
}), { planned: 0, attended: 1, skipped: 0, total: 1, rate: 100 });

// metric field: absent when not provided
var noMetricEntry = journal.normalizeEntry({ status: 'attended', note: 'ok' });
assert.strictEqual(noMetricEntry.metric, undefined);

// metric field: present when provided
var metricEntry = journal.normalizeEntry({ status: 'attended', note: 'ok', metric: { acCount: 4, rank: 100, timeSpentMinutes: 120 } });
assert.ok(metricEntry.metric);
assert.strictEqual(metricEntry.metric.acCount, 4);
assert.strictEqual(metricEntry.metric.rank, 100);
assert.strictEqual(metricEntry.metric.timeSpentMinutes, 120);

// metric field: non-numeric coerced
var badMetric = journal.normalizeEntry({ metric: { acCount: 'x', rank: -1 } });
assert.strictEqual(badMetric.metric.acCount, 0);
assert.strictEqual(badMetric.metric.rank, 0);

// metric field: null metric is omitted
var nullMetric = journal.normalizeEntry({ metric: null });
assert.strictEqual(nullMetric.metric, undefined);

// metric field: stored and retrieved through store
var metricStorage = fakeStorage();
var metricStore = journal.createJournalStore(metricStorage);
metricStore.set('https://a.com', { status: 'attended', metric: { acCount: 5, rank: 50 } });
var retrieved = metricStore.get('https://a.com');
assert.ok(retrieved.metric);
assert.strictEqual(retrieved.metric.acCount, 5);

// existing entries without metric still work (backward compat)
var legacyStorage = fakeStorage({ [journal.STORAGE_KEY]: JSON.stringify({ version: 1, entries: { 'https://old.com': { status: 'attended', note: 'legacy', updatedAt: '2026-01-01T00:00:00.000Z' } } }) });
var legacyStore = journal.createJournalStore(legacyStorage);
var legacy = legacyStore.get('https://old.com');
assert.strictEqual(legacy.status, 'attended');
assert.strictEqual(legacy.metric, undefined);

console.log('contest journal tests passed');
