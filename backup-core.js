(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CodeCalBackup = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var BACKUP_APP = 'CodeCal';
  var SCHEMA_VERSION = 1;
  var MAX_BYTES = 512 * 1024; // 512KB 上限，防止误导入超大文件

  // 允许备份的 localStorage 键（不含任何密钥、统计或主题偏好）
  var ALLOWED_KEYS = [
    'codecal_favorites_v1',
    'codecal_availability_v1',
    'codecal_journal_v1',
    'codecal_ai_profile_v1',
    'codecal_history_v1',
    'codecal_accounts_v1',
    'codecal_subscribe_plans_v1'
  ];

  // 明确排除的敏感或非用户数据键（记录用，不进入导出）
  var EXCLUDED_KEYS = [
    'codecal_ai_key',        // sessionStorage，API Key
    'codecal_ai_config_v1',  // AI 接口配置
    'codecal_stats',         // 访问统计
    'codecal_visitor_id',    // 访客 ID
    'theme',                 // 主题偏好
    'themeMode'              // 主题模式
  ];

  function safeGet(storage, key) {
    try {
      return storage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(storage, key, value) {
    try {
      storage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function safeRemove(storage, key) {
    try {
      storage.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  }

  function byteLength(str) {
    if (str === null || str === undefined) return 0;
    try {
      return new TextEncoder().encode(str).length;
    } catch (e) {
      // 回退：按 UTF-16 近似计算
      var n = 0;
      for (var i = 0; i < str.length; i++) {
        var code = str.charCodeAt(i);
        n += code < 0x80 ? 1 : code < 0x800 ? 2 : 2;
      }
      return n;
    }
  }

  function collectBackup(storage, now) {
    var data = {};
    var warnings = [];
    (Array.isArray(storage) ? storage : ALLOWED_KEYS).forEach(function (key) {
      // 支持 Node 测试注入自定义键清单（仅用于测试，浏览器总是用 ALLOWED_KEYS）
      if (Array.isArray(storage) && ALLOWED_KEYS.indexOf(key) === -1) {
        warnings.push({ key: key, reason: 'not_allowed' });
        return;
      }
      var raw = safeGet(storage, key);
      if (raw === null) {
        return; // 不存在的键跳过，不写入 data
      }
      // 验证是合法 JSON 才写入；损坏的跳过并记录警告
      try {
        JSON.parse(raw);
      } catch (e) {
        warnings.push({ key: key, reason: 'invalid_json' });
        return;
      }
      data[key] = raw;
    });
    return {
      app: BACKUP_APP,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date(now === undefined ? Date.now() : now).toISOString(),
      data: data,
      warnings: warnings
    };
  }

  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, reason: 'not_object' };
    }
    if (obj.app !== BACKUP_APP) {
      return { ok: false, reason: 'wrong_app' };
    }
    if (obj.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, reason: 'unsupported_version' };
    }
    if (obj.exportedAt !== undefined && typeof obj.exportedAt !== 'string') {
      return { ok: false, reason: 'invalid_exported_at' };
    }
    if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
      return { ok: false, reason: 'invalid_data' };
    }
    var keys = Object.keys(obj.data);
    var totalBytes = 0;
    for (var i = 0; i < keys.length; i++) {
      if (ALLOWED_KEYS.indexOf(keys[i]) === -1) {
        return { ok: false, reason: 'unknown_key', key: keys[i] };
      }
      var value = obj.data[keys[i]];
      if (typeof value !== 'string') {
        return { ok: false, reason: 'invalid_value', key: keys[i] };
      }
      try {
        JSON.parse(value);
      } catch (e) {
        return { ok: false, reason: 'invalid_json', key: keys[i] };
      }
      totalBytes += byteLength(value);
    }
    if (totalBytes > MAX_BYTES) {
      return { ok: false, reason: 'too_large' };
    }
    return { ok: true, reason: 'valid', keys: keys, totalBytes: totalBytes };
  }

  function previewRestore(payload, storage) {
    var check = validateBackup(payload);
    if (!check.ok) return check;

    var toRestore = {};
    var toKeep = [];
    var currentValues = {};
    var keys = check.keys;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var current = safeGet(storage, key);
      if (current === null) {
        toKeep.push(key); // 本地不存在，恢复将新增
      } else if (current !== payload.data[key]) {
        toRestore[key] = { currentBytes: byteLength(current), backupBytes: byteLength(payload.data[key]) };
        currentValues[key] = current;
      }
      // 值相同的键跳过，不覆盖
    }
    return {
      ok: true,
      toRestore: toRestore,
      toAdd: toKeep,
      totalRestore: Object.keys(toRestore).length + toKeep.length,
      exportedAt: check.exportedAt,
      reason: 'preview_ok'
    };
  }

  function applyRestore(payload, storage) {
    var check = validateBackup(payload);
    if (!check.ok) return check;

    var keys = check.keys;
    var snapshots = {};
    var applied = [];
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var current = safeGet(storage, key);
      if (current === payload.data[key]) continue; // 值相同不写
      if (current !== null) {
        snapshots[key] = current;
      } else {
        snapshots[key] = null; // 标记为新增，回滚时删除
        snapshots['\u0000new\u0000' + key] = true;
      }
      if (!safeSet(storage, key, payload.data[key])) {
        // 写入失败：回滚已写入的键
        for (var j = 0; j < applied.length; j++) {
          var rollbackKey = applied[j];
          if (snapshots['\u0000new\u0000' + rollbackKey]) {
            safeRemove(storage, rollbackKey);
          } else {
            safeSet(storage, rollbackKey, snapshots[rollbackKey]);
          }
        }
        return { ok: false, reason: 'set_failed', key: key, restored: applied };
      }
      applied.push(key);
    }
    return {
      ok: true,
      reason: 'restore_ok',
      applied: applied,
      skipped: keys.length - applied.length
    };
  }

  return {
    ALLOWED_KEYS: ALLOWED_KEYS,
    EXCLUDED_KEYS: EXCLUDED_KEYS,
    MAX_BYTES: MAX_BYTES,
    collectBackup: collectBackup,
    validateBackup: validateBackup,
    previewRestore: previewRestore,
    applyRestore: applyRestore,
    byteLength: byteLength
  };
});
