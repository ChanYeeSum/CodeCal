const assert = require('assert');
const { createFavorites, STORAGE_KEY } = require('../assets/js/contest-favorites.js');

function fakeStorage(initial) {
  const store = Object.assign({}, initial || {});
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
    dump() { return store; }
  };
}

// 初始为空
let storage = fakeStorage();
let fav = createFavorites(storage);
assert.deepStrictEqual(fav.list(), []);
assert.strictEqual(fav.has('https://a.com'), false);

// 添加、查询、重复 toggle 取消
assert.strictEqual(fav.toggle('https://a.com'), true);
assert.strictEqual(fav.toggle('https://b.com'), true);
assert.deepStrictEqual(fav.list(), ['https://a.com', 'https://b.com']);
assert.strictEqual(fav.has('https://a.com'), true);
assert.strictEqual(fav.toggle('https://a.com'), false);
assert.deepStrictEqual(fav.list(), ['https://b.com']);
assert.ok(storage.dump()[STORAGE_KEY].includes('https://b.com'));

// 损坏 JSON 与非法值恢复为空
storage = fakeStorage({ [STORAGE_KEY]: '{bad json' });
fav = createFavorites(storage);
assert.deepStrictEqual(fav.list(), []);
storage = fakeStorage({ [STORAGE_KEY]: JSON.stringify(['https://a.com', '', 123, 'https://a.com']) });
fav = createFavorites(storage);
assert.deepStrictEqual(fav.list(), ['https://a.com']);

// 存储抛异常时仍可在内存中工作
storage = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('denied'); }
};
fav = createFavorites(storage);
assert.strictEqual(fav.toggle('https://c.com'), true);
assert.strictEqual(fav.has('https://c.com'), true);

// clear
storage = fakeStorage();
fav = createFavorites(storage);
fav.toggle('https://a.com');
fav.clear();
assert.deepStrictEqual(fav.list(), []);

console.log('favorites tests passed');
