const assert = require('assert');
const accounts = require('../assets/js/account-core.js');

const NOW = Date.now();

function cfApi(overrides) {
  return {
    status: 'OK',
    result: [{
      handle: 'tourist',
      name: 'Gennady Korotkevich',
      rank: '1',
      rating: '3900',
      maxRating: '3900'
    }]
  };
}

// ---- handle 校验 ----
assert.strictEqual(accounts.normalizeHandle('tourist'), 'tourist');
assert.strictEqual(accounts.normalizeHandle('  tourist  '), 'tourist');
assert.strictEqual(accounts.normalizeHandle('a_b1'), 'a_b1');
assert.strictEqual(accounts.normalizeHandle(''), '');
assert.strictEqual(accounts.normalizeHandle('has space'), '');
assert.strictEqual(accounts.normalizeHandle('sp<script>'), '');
assert.strictEqual(accounts.normalizeHandle(null), '');
assert.strictEqual(accounts.normalizeHandle(12345), '');

// ---- Codeforces API 规范化 ----
let parsed = accounts.parseCodeforcesApi(cfApi());
assert.strictEqual(parsed.ok, true);
assert.strictEqual(parsed.data.rating, '3900');
assert.strictEqual(parsed.data.rank, '1');
assert.strictEqual(parsed.data.maxRating, '3900');
assert.strictEqual(parsed.data.handle, 'tourist');

parsed = accounts.parseCodeforcesApi({ status: 'FAILED', comment: "User handle doesn't exist" });
assert.strictEqual(parsed.ok, false);
assert.strictEqual(parsed.error, 'user_not_found');

parsed = accounts.parseCodeforcesApi({ status: 'FAILED', comment: 'Internal error' });
assert.strictEqual(parsed.ok, false);
assert.strictEqual(parsed.error, 'api_failed');

parsed = accounts.parseCodeforcesApi(null);
assert.strictEqual(parsed.ok, false);
assert.strictEqual(parsed.error, 'invalid_response');

parsed = accounts.parseCodeforcesApi({ status: 'OK', result: [] });
assert.strictEqual(parsed.ok, false);
assert.strictEqual(parsed.error, 'invalid_response');

// ---- 手动粘贴解析 ----
parsed = accounts.parseManualText('Rating: 2100');
assert.strictEqual(parsed.ok, true);
assert.strictEqual(parsed.data.rating, '2100');

parsed = accounts.parseManualText('rank：512');
assert.strictEqual(parsed.ok, true);
assert.strictEqual(parsed.data.rank, '512');

parsed = accounts.parseManualText('some random text');
assert.strictEqual(parsed.ok, false);
assert.strictEqual(parsed.error, 'unrecognized_format');

parsed = accounts.parseManualText('');
assert.strictEqual(parsed.ok, false);
assert.strictEqual(parsed.error, 'empty_input');

// ---- normalizeEntry ----
let entry = accounts.normalizeEntry('Codeforces', 'tourist', { rating: '3900', rank: '1' }, 'auto', NOW);
assert.strictEqual(entry.handle, 'tourist');
assert.strictEqual(entry.source, 'auto');
assert.strictEqual(entry.data.rating, '3900');

entry = accounts.normalizeEntry('luogu', 'u_1', { note: 'x'.repeat(600) }, 'manual', NOW);
assert.strictEqual(entry.data.note.length, 500);

assert.strictEqual(accounts.normalizeEntry('UnknownPlatform', 'h', {}, 'manual', NOW), null);
assert.strictEqual(accounts.normalizeEntry('Codeforces', '', { rating: '1' }, 'manual', NOW), null);
assert.strictEqual(accounts.normalizeEntry('Codeforces', 'tourist', null, 'manual', NOW), null);

// ---- 存储 ----
const mem = (function () {
  var map = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem: function (k, v) { map[k] = String(v); },
    removeItem: function (k) { delete map[k]; }
  };
})();

const store = accounts.createAccountStore(mem);
let state = store.load();
assert.strictEqual(state.accounts.Codeforces, undefined);

state.accounts.Codeforces = accounts.normalizeEntry('Codeforces', 'tourist', { rating: '3900' }, 'auto', NOW);
assert.strictEqual(store.save(state), true);
state = store.load();
assert.strictEqual(state.accounts.Codeforces.data.rating, '3900');

// 损坏 JSON 回退空数据
mem.setItem(accounts.STORAGE_KEY, '{broken json');
state = store.load();
assert.deepStrictEqual(state, { version: 1, accounts: {} });

// 非法结构回退空数据
mem.setItem(accounts.STORAGE_KEY, JSON.stringify({ accounts: [{ broken: true }] }));
state = store.load();
assert.deepStrictEqual(state, { version: 1, accounts: {} });

// 未知平台条目被丢弃
mem.setItem(accounts.STORAGE_KEY, JSON.stringify({
  version: 1,
  accounts: {
    'UnknownPlatform': { handle: 'h', data: {}, source: 'manual', updatedAt: NOW }
  }
}));
state = store.load();
assert.strictEqual(Object.keys(state.accounts).length, 0);

// 禁用存储不抛异常
const throwing = {
  getItem: function () { throw new Error('denied'); },
  setItem: function () { throw new Error('denied'); },
  removeItem: function () { throw new Error('denied'); }
};
const tstore = accounts.createAccountStore(throwing);
assert.deepStrictEqual(tstore.load(), { version: 1, accounts: {} });
assert.strictEqual(tstore.save({ version: 1, accounts: {} }), false);
assert.strictEqual(tstore.clear(), false);

// ---- 陈旧判定 ----
assert.strictEqual(accounts.isStale(NOW, 30), false);
assert.strictEqual(accounts.isStale(NOW - 31 * 24 * 60 * 60 * 1000, 30), true);
assert.strictEqual(accounts.isStale(NOW - 31 * 24 * 60 * 60 * 1000), true); // 默认 30 天
assert.strictEqual(accounts.isStale('bad'), true);

assert.strictEqual(accounts.updatedAtText(NOW), '今天更新');
assert.strictEqual(accounts.updatedAtText(NOW, 'en'), 'updated today');
assert.strictEqual(accounts.updatedAtText(NOW - 24 * 60 * 60 * 1000), '1 天前更新');
assert.strictEqual(accounts.updatedAtText(NOW - 3 * 24 * 60 * 60 * 1000, 'en'), 'updated 3 days ago');

// ---- 平台顺序与标签 ----
assert.deepStrictEqual(accounts.PLATFORMS, ['Codeforces', 'AtCoder', 'NowCoder', 'luogu', 'LeetCode']);
assert.strictEqual(accounts.platformLabel('NowCoder'), '牛客');
assert.strictEqual(accounts.platformLabel('luogu'), '洛谷');

console.log('account-core: all assertions passed');
