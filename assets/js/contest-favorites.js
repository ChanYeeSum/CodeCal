(function (root) {
  var STORAGE_KEY = 'codecal_favorites_v1';

  function normalize(list) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    return list.filter(function (item) {
      if (typeof item !== 'string' || !item.trim()) return false;
      if (seen[item]) return false;
      seen[item] = true;
      return true;
    });
  }

  function createFavorites(storage) {
    var memory = [];

    function read() {
      if (!storage) return memory.slice();
      try {
        var raw = storage.getItem(STORAGE_KEY);
        if (!raw) return [];
        return normalize(JSON.parse(raw));
      } catch (e) {
        return memory.slice();
      }
    }

    function write(list) {
      var normalized = normalize(list);
      memory = normalized.slice();
      if (!storage) return;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      } catch (e) {
        // 隐私模式或存储已满时保留内存状态
      }
    }

    return {
      list: function () { return read(); },
      has: function (url) { return read().indexOf(url) !== -1; },
      toggle: function (url) {
        if (typeof url !== 'string' || !url) return false;
        var items = read();
        var index = items.indexOf(url);
        var added;
        if (index === -1) {
          items.push(url);
          added = true;
        } else {
          items.splice(index, 1);
          added = false;
        }
        write(items);
        return added;
      },
      clear: function () { write([]); }
    };
  }

  var storage = null;
  try { storage = root.localStorage; } catch (e) {}

  root.CodeCalFavorites = createFavorites(storage);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      STORAGE_KEY: STORAGE_KEY,
      createFavorites: createFavorites
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
