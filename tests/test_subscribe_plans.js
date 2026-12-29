const assert = require('assert');
const plans = require('../assets/js/subscribe-plans.js');

function mockStorage(initial) {
  var map = Object.assign({}, initial || {});
  var disabled = false;
  return {
    getItem: function (k) {
      if (disabled) throw new Error('storage disabled');
      return k in map ? map[k] : null;
    },
    setItem: function (k, v) {
      if (disabled) throw new Error('storage disabled');
      map[k] = String(v);
    },
    removeItem: function (k) { delete map[k]; },
    _disable: function () { disabled = true; },
    _dump: function () { return map; }
  };
}

var U1 = 'https://codeforces.com/contest/2000';
var U2 = 'https://atcoder.jp/contests/abc400';
var U3 = 'https://leetcode.com/contest/weekly-500';
var BAD = ['javascript:alert(1)', 'ftp://example.com/a', '/relative/path', 'not a url', 123, null];

// ---- cleanName / cleanUrls ----
assert.strictEqual(plans.cleanName('  本周  重点 '), '本周 重点');
assert.strictEqual(plans.cleanName('a'.repeat(200)).length, plans.MAX_NAME_LEN);
assert.deepStrictEqual(plans.cleanUrls([U1, U1, U2].concat(BAD)), [U1, U2]);
assert.strictEqual(plans.cleanUrls('not-array').length, 0);

// ---- 新建 / 切换 / 覆盖 / 删除 ----
var s = mockStorage();
var store = plans.createPlanStore(s);
assert.deepStrictEqual(store.getPlans(), []);
assert.strictEqual(store.getActivePlan(), null);

var c1 = store.create('本周重点', [U1, U2]);
assert.strictEqual(c1.ok, true);
assert.strictEqual(c1.reason, 'created');
assert.strictEqual(store.getPlans().length, 1);
assert.strictEqual(store.getActivePlan().name, '本周重点');
var id1 = c1.plan.id;

var c2 = store.create('周末赛', [U3]);
assert.strictEqual(c2.ok, true);
assert.strictEqual(store.getActivePlan().id, c2.plan.id);
assert.strictEqual(store.setActive(id1).ok, true);
assert.strictEqual(store.getActivePlan().id, id1);
assert.strictEqual(store.setActive('missing').reason, 'not_found');

var u1 = store.update(id1, { name: '本周重点(改)', urls: [U3] });
assert.strictEqual(u1.ok, true);
assert.strictEqual(store.getActivePlan().urls[0], U3);
assert.strictEqual(store.rename(id1, '   ').reason, 'invalid_name');
assert.strictEqual(store.update('missing', { name: 'x' }).reason, 'not_found');

assert.strictEqual(store.remove(c2.plan.id).ok, true);
assert.strictEqual(store.getPlans().length, 1);
assert.strictEqual(store.remove(id1).ok, true);
assert.strictEqual(store.getActivePlan(), null);
assert.strictEqual(store.remove(id1).reason, 'not_found');

// ---- 重名与数量上限 ----
var s2 = mockStorage();
var st2 = plans.createPlanStore(s2);
assert.strictEqual(st2.create('方案A', [U1]).ok, true);
assert.strictEqual(st2.create(' 方案A ', [U2]).reason, 'duplicate_name');
assert.strictEqual(st2.create('', [U1]).reason, 'invalid_name');
for (var i = 0; i < plans.MAX_PLANS + 3; i++) {
  st2.create('方案_' + i, [U1]);
}
assert.strictEqual(st2.getPlans().length, plans.MAX_PLANS);
assert.strictEqual(st2.create('超出上限', [U1]).reason, 'limit_reached');

// ---- normalizePlans 去重与容错 ----
var normalized = plans.normalizePlans({
  activeId: 'gone',
  plans: [
    { id: 'a', name: '甲', urls: [U1, U1] },
    { id: 'a', name: '甲', urls: [U2] },
    { id: 'b', name: '乙', urls: BAD }
  ]
});
assert.strictEqual(normalized.plans.length, 2);
assert.deepStrictEqual(normalized.plans[0].urls, [U1]);
assert.strictEqual(normalized.activeId, normalized.plans[0].id);
assert.deepStrictEqual(plans.normalizePlans(null), { version: 1, activeId: null, plans: [] });
assert.deepStrictEqual(plans.normalizePlans({ plans: 'oops' }).plans, []);

// ---- 损坏存储与禁用存储 ----
var sBad = mockStorage({ [plans.STORAGE_KEY]: 'not-json{{{' });
assert.deepStrictEqual(plans.createPlanStore(sBad).getPlans(), []);
var sOff = mockStorage();
sOff._disable();
var stOff = plans.createPlanStore(sOff);
assert.deepStrictEqual(stOff.getPlans(), []);
assert.strictEqual(stOff.create('X', [U1]).reason, 'set_failed');

// ---- 导出 / 导入（merge / replace） ----
var s3 = mockStorage();
var st3 = plans.createPlanStore(s3);
st3.create('本地方案', [U1]);
var json = st3.exportJson();
assert.ok(json.includes('"app": "CodeCalSubscribePlans"'));
assert.ok(json.includes(U1));

// merge：同名跳过，新名追加
var importMerge = plans.importPlans({
  app: 'CodeCalSubscribePlans',
  schemaVersion: 1,
  plans: [
    { id: 'x', name: '本地方案', urls: [U2] },
    { id: 'y', name: '导入方案', urls: [U2, U3] }
  ]
}, 'merge', st3.load());
assert.strictEqual(importMerge.ok, true);
assert.strictEqual(importMerge.mode, 'merge');
assert.strictEqual(importMerge.skipped, 1);
assert.deepStrictEqual(importMerge.state.plans.map(function (p) { return p.name; }), ['本地方案', '导入方案']);

// replace：只保留导入方案
var importReplace = plans.importPlans(json, 'replace', st3.load());
assert.strictEqual(importReplace.ok, true);
assert.deepStrictEqual(importReplace.state.plans.map(function (p) { return p.name; }), ['本地方案']);

// store.importJson 往返
var s4 = mockStorage();
var st4 = plans.createPlanStore(s4);
st4.create('备份', [U1, U2]);
var exported = st4.exportJson();
st4.remove(st4.getPlans()[0].id);
assert.strictEqual(st4.getPlans().length, 0);
var restored = st4.importJson(exported, 'replace');
assert.strictEqual(restored.ok, true);
assert.deepStrictEqual(st4.getPlans()[0].urls, [U1, U2]);

// 非法导入
assert.strictEqual(plans.importPlans('not-json', 'merge').reason, 'invalid_json');
assert.strictEqual(plans.importPlans({ app: 'Other', plans: [] }, 'merge').reason, 'wrong_app');
assert.strictEqual(plans.importPlans({ schemaVersion: 99, plans: [] }, 'merge').reason, 'unsupported_version');
assert.strictEqual(plans.importPlans({ plans: [] }, 'merge').reason, 'empty_plans');
assert.strictEqual(plans.importPlans({}, 'merge').reason, 'no_plans');

console.log('test_subscribe_plans.js passed');
