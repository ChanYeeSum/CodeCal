const assert = require('assert');
const tz = require('../assets/js/timezone-core.js');

function mockStorage(initial) {
  var map = Object.assign({}, initial || {});
  var disabled = false;
  return {
    getItem: function (k) {
      if (disabled) throw new Error('disabled');
      return k in map ? map[k] : null;
    },
    setItem: function (k, v) {
      if (disabled) throw new Error('disabled');
      map[k] = String(v);
    },
    _disable: function () { disabled = true; }
  };
}

var BJ_TIME = '2026-01-05 20:00:00'; // 北京时间 20:00 = UTC 12:00
var NY_ZONE = 'America/New_York';    // 冬季 UTC-5 → 07:00
var TOKYO_ZONE = 'Asia/Tokyo';       // UTC+9 → 21:00

// ---- 模式读写与容错 ----
var s = mockStorage();
assert.strictEqual(tz.getMode(s), 'beijing');
assert.strictEqual(tz.getMode(null), 'beijing');
assert.strictEqual(tz.setMode(s, 'local').ok, true);
assert.strictEqual(tz.getMode(s), 'local');
assert.strictEqual(tz.setMode(s, 'weird').mode, 'beijing');
assert.strictEqual(tz.getMode(s), 'beijing');
assert.strictEqual(tz.getMode(mockStorage({ [tz.STORAGE_KEY]: 'local' })), 'local');
assert.strictEqual(tz.getMode(mockStorage({ [tz.STORAGE_KEY]: 'not-json{{{' })), 'beijing');
var sOff = mockStorage();
sOff._disable();
assert.strictEqual(tz.getMode(sOff), 'beijing');
assert.strictEqual(tz.setMode(sOff, 'local').ok, false);

// ---- resolveTimeZone ----
assert.strictEqual(tz.resolveTimeZone('beijing', NY_ZONE), 'Asia/Shanghai');
assert.strictEqual(tz.resolveTimeZone('local', NY_ZONE), NY_ZONE);
assert.strictEqual(tz.normalizeMode('LOCAL'), 'beijing');

// ---- 核心：北京时间字符串按目标时区转换 ----
assert.strictEqual(tz.formatDateTime(BJ_TIME, 'Asia/Shanghai'), BJ_TIME);
assert.strictEqual(tz.formatDateTime(BJ_TIME, NY_ZONE), '2026-01-05 07:00:00');
assert.strictEqual(tz.formatDateTime(BJ_TIME, TOKYO_ZONE), '2026-01-05 21:00:00');
assert.strictEqual(tz.formatTime(BJ_TIME, NY_ZONE), '07:00');
assert.strictEqual(tz.formatDate(BJ_TIME, NY_ZONE), '2026/01/05');
assert.strictEqual(tz.getDateKey(BJ_TIME, NY_ZONE), '2026-01-05');
assert.strictEqual(tz.formatDateTime(BJ_TIME, 'Invalid/Zone'), '');
assert.strictEqual(tz.formatDateTime(null, 'Asia/Shanghai'), '');

// 跨日场景：北京时间凌晨 → 纽约前一天
assert.strictEqual(tz.formatDateTime('2026-01-05 02:00:00', NY_ZONE), '2026-01-04 13:00:00');
assert.strictEqual(tz.getDateKey('2026-01-05 02:00:00', NY_ZONE), '2026-01-04');

// ---- 展示层入口 ----
assert.strictEqual(tz.formatDisplay(BJ_TIME, 'beijing', NY_ZONE), BJ_TIME);
assert.strictEqual(tz.formatDisplay(BJ_TIME, 'local', NY_ZONE), '2026-01-05 07:00:00');
assert.strictEqual(tz.formatDisplayTime(BJ_TIME, 'local', NY_ZONE), '07:00');
assert.strictEqual(tz.formatDisplayDate(BJ_TIME, 'local', NY_ZONE), '2026/01/05');

// ---- 标签 ----
assert.strictEqual(tz.formatOffsetLabel('Asia/Shanghai', BJ_TIME), 'UTC+08:00');
assert.strictEqual(tz.formatOffsetLabel(NY_ZONE, BJ_TIME), 'UTC-05:00');
assert.ok(tz.getDisplayLabel('beijing', 'zh', NY_ZONE).includes('北京时间'));
assert.ok(tz.getDisplayLabel('local', 'en', NY_ZONE).includes('Local time'));
assert.ok(tz.getDisplayLabel('local', 'en', NY_ZONE).includes('UTC-05:00'));

console.log('test_timezone.js passed');
