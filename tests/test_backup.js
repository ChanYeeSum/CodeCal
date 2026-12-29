const assert = require('assert');
const backup = require('../assets/js/backup-core.js');

function mockStorage(initial) {
  var map = Object.assign({}, initial || {});
  var failKey = null;
  return {
    getItem: function (k) { return k in map ? map[k] : null; },
    setItem: function (k, v) {
      if (k === failKey) throw new Error('quota exceeded');
      map[k] = String(v);
    },
    removeItem: function (k) { delete map[k]; },
    _setFailKey: function (k) { failKey = k; },
    _dump: function () { return map; }
  };
}

const NOW = '2026-01-01T00:00:00.000Z';
const K_FAV = 'codecal_favorites_v1';
const K_JOURNAL = 'codecal_journal_v1';
const K_HIST = 'codecal_history_v1';

// ---- 允许清单与敏感键排除 ----
assert.ok(backup.ALLOWED_KEYS.includes(K_FAV));
assert.ok(backup.ALLOWED_KEYS.includes('codecal_accounts_v1'));
assert.ok(backup.EXCLUDED_KEYS.includes('codecal_ai_key'));
assert.ok(backup.EXCLUDED_KEYS.includes('codecal_ai_config_v1'));
assert.ok(backup.EXCLUDED_KEYS.includes('codecal_stats'));
assert.ok(backup.EXCLUDED_KEYS.includes('codecal_visitor_id'));
assert.ok(backup.EXCLUDED_KEYS.includes('theme'));
// 敏感键绝不在允许清单中
backup.EXCLUDED_KEYS.forEach(function (k) {
  assert.strictEqual(backup.ALLOWED_KEYS.includes(k), false, 'excluded key in allowed: ' + k);
});

// ---- collectBackup：只收集允许键，跳过缺失与损坏 ----
var s = mockStorage({
  [K_FAV]: '["a","b"]',
  [K_JOURNAL]: '{"entries":{}}',
  'codecal_ai_key': 'sk-secret',      // 敏感键必须不进入导出
  'codecal_stats': '{"pv":1}',        // 非允许键
  'theme': 'dark'                     // 主题键
});
var out = backup.collectBackup(s, NOW);
assert.strictEqual(out.app, 'CodeCal');
assert.strictEqual(out.schemaVersion, 1);
assert.strictEqual(out.exportedAt, NOW);
assert.deepStrictEqual(Object.keys(out.data).sort(), [K_FAV, K_JOURNAL]);
assert.ok(!JSON.stringify(out).includes('sk-secret'));

// 损坏 JSON 键被跳过并记录警告
var sBad = mockStorage({ [K_FAV]: 'not-json{{{' });
var outBad = backup.collectBackup(sBad, NOW);
assert.deepStrictEqual(outBad.data, {});
assert.strictEqual(outBad.warnings.length, 1);
assert.strictEqual(outBad.warnings[0].reason, 'invalid_json');

// 空存储 → 空备份（仍合法）
var outEmpty = backup.collectBackup(mockStorage(), NOW);
assert.deepStrictEqual(outEmpty.data, {});
assert.deepStrictEqual(outEmpty.warnings, []);

// ---- validateBackup：结构 / 版本 / 未知键 / 大小 ----
assert.strictEqual(backup.validateBackup(null).ok, false);
assert.strictEqual(backup.validateBackup('x').ok, false);
assert.strictEqual(backup.validateBackup([]).ok, false);
assert.strictEqual(backup.validateBackup({ app: 'Other', schemaVersion: 1, data: {} }).reason, 'wrong_app');
assert.strictEqual(backup.validateBackup({ app: 'CodeCal', schemaVersion: 2, data: {} }).reason, 'unsupported_version');
assert.strictEqual(backup.validateBackup({ app: 'CodeCal', schemaVersion: 1 }).reason, 'invalid_data');
assert.strictEqual(backup.validateBackup({ app: 'CodeCal', schemaVersion: 1, data: [] }).reason, 'invalid_data');
assert.strictEqual(
  backup.validateBackup({ app: 'CodeCal', schemaVersion: 1, data: { unknown_key: 'x' } }).reason,
  'unknown_key'
);
assert.strictEqual(
  backup.validateBackup({ app: 'CodeCal', schemaVersion: 1, data: { [K_FAV]: 123 } }).reason,
  'invalid_value'
);
assert.strictEqual(
  backup.validateBackup({ app: 'CodeCal', schemaVersion: 1, data: { [K_FAV]: 'not-json' } }).reason,
  'invalid_json'
);

// 超大备份拒绝
var big = '["' + 'a'.repeat(600 * 1024) + '"]';
assert.strictEqual(
  backup.validateBackup({ app: 'CodeCal', schemaVersion: 1, data: { [K_FAV]: big } }).reason,
  'too_large'
);

// 合法备份
var good = { app: 'CodeCal', schemaVersion: 1, exportedAt: NOW, data: { [K_FAV]: '["a"]' } };
var v = backup.validateBackup(good);
assert.strictEqual(v.ok, true);
assert.deepStrictEqual(v.keys, [K_FAV]);

// exportedAt 缺失允许（宽松），非字符串拒绝
assert.strictEqual(backup.validateBackup({ app: 'CodeCal', schemaVersion: 1, data: {} }).ok, true);
assert.strictEqual(
  backup.validateBackup({ app: 'CodeCal', schemaVersion: 1, exportedAt: 123, data: {} }).reason,
  'invalid_exported_at'
);

// ---- previewRestore：只报告差异 ----
var payload = { app: 'CodeCal', schemaVersion: 1, exportedAt: NOW, data: {
  [K_FAV]: '["new"]',
  [K_JOURNAL]: '{"n":2}'
} };
// 全新存储：都是新增
var pv1 = backup.previewRestore(payload, mockStorage());
assert.strictEqual(pv1.ok, true);
assert.strictEqual(pv1.totalRestore, 2);
assert.deepStrictEqual(pv1.toAdd.sort(), [K_FAV, K_JOURNAL]);
// 一致 + 冲突混合：只报告冲突
var pv2 = backup.previewRestore(payload, mockStorage({
  [K_FAV]: '["new"]',        // 相同 → 跳过
  [K_JOURNAL]: '{"n":1}'     // 不同 → 覆盖
}));
assert.strictEqual(pv2.totalRestore, 1);
assert.ok(pv2.toRestore[K_JOURNAL]);
assert.strictEqual(pv2.toAdd.length, 0);

// ---- applyRestore：只覆盖存在的键 + 回滚 ----
// 全新存储恢复
var t1 = mockStorage();
var r1 = backup.applyRestore(payload, t1);
assert.strictEqual(r1.ok, true);
assert.strictEqual(t1.getItem(K_FAV), '["new"]');
assert.strictEqual(t1.getItem(K_JOURNAL), '{"n":2}');
// 未涉及的键不受影响
assert.strictEqual(t1.getItem('theme'), null);
assert.strictEqual(t1.getItem('codecal_ai_key'), null);

// 覆盖现有值
var t2 = mockStorage({ [K_FAV]: '["old"]', 'other_key': 'keep' });
var r2 = backup.applyRestore(payload, t2);
assert.strictEqual(r2.ok, true);
assert.strictEqual(t2.getItem(K_FAV), '["new"]');
assert.strictEqual(t2.getItem('other_key'), 'keep'); // 备份外的键不被删除

// 值相同的键不写
var t3 = mockStorage({ [K_FAV]: '["new"]' });
var r3 = backup.applyRestore(payload, t3);
assert.strictEqual(r3.ok, true);
assert.deepStrictEqual(r3.applied, [K_JOURNAL]);

// 写入失败回滚：已覆盖的键恢复原值
var t4 = mockStorage({ [K_FAV]: '["old"]' });
t4._setFailKey(K_JOURNAL);
var r4 = backup.applyRestore(payload, t4);
assert.strictEqual(r4.ok, false);
assert.strictEqual(r4.reason, 'set_failed');
assert.strictEqual(t4.getItem(K_FAV), '["old"]'); // 回滚成功

// 写入失败回滚：新增的键被删除
var t5 = mockStorage({});
t5._setFailKey(K_JOURNAL);
var r5 = backup.applyRestore(payload, t5);
assert.strictEqual(r5.ok, false);
assert.strictEqual(t5.getItem(K_FAV), null); // 新增键被回滚删除

// 非法 payload 拒绝恢复
assert.strictEqual(backup.applyRestore({ app: 'X' }, mockStorage()).ok, false);

// ---- 往返：collect → apply 到新存储 → 值一致 ----
var src = mockStorage({
  [K_FAV]: '["x","y"]',
  [K_HIST]: '[{"platform":"CF"}]'
});
var round = backup.collectBackup(src, NOW);
var dst = mockStorage();
assert.strictEqual(backup.applyRestore(round, dst).ok, true);
assert.strictEqual(dst.getItem(K_FAV), '["x","y"]');
assert.strictEqual(dst.getItem(K_HIST), '[{"platform":"CF"}]');
assert.strictEqual(dst.getItem('codecal_ai_key'), null);

console.log('backup tests passed');
