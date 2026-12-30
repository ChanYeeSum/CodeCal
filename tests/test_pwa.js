const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const pwa = require('../assets/js/pwa-core.js');

const ROOT = path.join(__dirname, '..');
const ORIGIN = 'https://chanyeesum.github.io/CodeCal/';

function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

function pngSize(relative) {
  const buf = fs.readFileSync(path.join(ROOT, relative));
  assert.strictEqual(buf.slice(1, 4).toString('ascii'), 'PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

// --- 缓存基础配置 ---
assert.strictEqual(pwa.CACHE_PREFIX, 'codecal-pwa-');
assert.ok(pwa.CACHE_NAME.startsWith(pwa.CACHE_PREFIX));
assert.ok(['codecal-pwa-v1', 'codecal-pwa-v2', 'codecal-pwa-v3', 'codecal-pwa-v4'].includes(pwa.CACHE_NAME), 'cache version should be bumped when the app shell changes: ' + pwa.CACHE_NAME);
assert.ok(pwa.APP_SHELL.length > 0);
pwa.APP_SHELL.forEach(function (rel) {
  assert.ok(fs.existsSync(path.join(ROOT, rel)), 'precache asset missing: ' + rel);
});

// --- 可缓存判定 ---
assert.strictEqual(pwa.isCacheable('./zh-CN/index.html', ORIGIN), true);
assert.strictEqual(pwa.isCacheable('https://chanyeesum.github.io/CodeCal/contests.json', ORIGIN), true);
assert.strictEqual(pwa.isCacheable({ url: ORIGIN + 'index.css', method: 'GET' }, ORIGIN), true);
assert.strictEqual(pwa.isCacheable({ url: ORIGIN + 'index.css', method: 'POST' }, ORIGIN), false);
assert.strictEqual(pwa.isCacheable({
  url: ORIGIN + 'index.css',
  method: 'GET',
  headers: { get: key => key === 'authorization' ? 'Bearer secret' : null }
}, ORIGIN), false);
assert.strictEqual(pwa.isCacheable('https://api.openai.com/v1/chat/completions', ORIGIN), false);
assert.strictEqual(pwa.isCacheable('./chat/completions', ORIGIN), false);
assert.strictEqual(pwa.isCacheable('./mailer/config.json', ORIGIN), false);
assert.strictEqual(pwa.isCacheable('https://unpkg.com/vue@3/dist/vue.global.js', ORIGIN), true);
assert.strictEqual(pwa.isCacheable('https://fonts.googleapis.com/css2?family=Space+Grotesk', ORIGIN), true);
assert.strictEqual(pwa.isCacheable('https://fonts.gstatic.com/s/spacegrotesk/a.woff2', ORIGIN), true);
assert.strictEqual(pwa.isCacheable('https://unpkg.com/vue@3/index.html', ORIGIN), false);
assert.strictEqual(pwa.isCacheable('https://evil.example.com/a.js', ORIGIN), false);
assert.strictEqual(pwa.isCacheable('data:text/plain,hi', ORIGIN), false);
assert.strictEqual(pwa.isCacheable('ftp://example.com/a.js', ORIGIN), false);

// --- 缓存策略 ---
assert.strictEqual(pwa.strategyFor('./zh-CN/index.html', ORIGIN), 'network-first');
assert.strictEqual(pwa.strategyFor('https://chanyeesum.github.io/CodeCal/', ORIGIN), 'network-first');
assert.strictEqual(pwa.strategyFor('./contests.json', ORIGIN), 'network-first');
assert.strictEqual(pwa.strategyFor('./feeds/all.ics', ORIGIN), 'network-first');
assert.strictEqual(pwa.strategyFor('./index.css', ORIGIN), 'cache-first');
assert.strictEqual(pwa.strategyFor('./pwa.js', ORIGIN), 'cache-first');
assert.strictEqual(pwa.strategyFor('./icons/pwa-192.png', ORIGIN), 'cache-first');
assert.strictEqual(pwa.strategyFor('https://unpkg.com/vue@3/dist/vue.global.js', ORIGIN), 'cache-first');
assert.strictEqual(pwa.strategyFor('https://evil.example.com/a.js', ORIGIN), 'network-only');

// --- 旧缓存清理与文案 ---
assert.deepStrictEqual(
  pwa.pruneCaches(['codecal-pwa-v1', 'codecal-pwa-v0', 'other-cache', 'codecal-static'], pwa.CACHE_PREFIX, 'codecal-pwa-v1'),
  ['codecal-pwa-v0']
);
assert.ok(pwa.getOfflineMessage('zh-CN').includes('缓存'));
assert.ok(pwa.getOfflineMessage('en').includes('Offline'));
assert.ok(pwa.getUpdateMessage('zh-CN').includes('刷新'));
assert.ok(pwa.getUpdateMessage('en').includes('version'));

// --- 清单、脚本与页面接入 ---
const manifest = JSON.parse(read('manifest.webmanifest'));
assert.strictEqual(manifest.name, 'CodeCal - 编程竞赛日历');
assert.strictEqual(manifest.start_url, './');
assert.strictEqual(manifest.scope, './');
assert.strictEqual(manifest.display, 'standalone');
assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
manifest.icons.forEach(icon => assert.ok(fs.existsSync(path.join(ROOT, icon.src))));
assert.deepStrictEqual(pngSize('icons/pwa-192.png'), [192, 192]);
assert.deepStrictEqual(pngSize('icons/pwa-512.png'), [512, 512]);

const sw = read('assets/js/sw.js');
assert.ok(sw.includes("importScripts('pwa-core.js')"));
assert.ok(sw.includes('SKIP_WAITING'));
new vm.Script(sw, { filename: 'sw.js' });
new vm.Script(read('assets/js/pwa.js'), { filename: 'pwa.js' });

const pages = [
  ['index.html', '', 'assets/'],
  ['zh-CN/index.html', '../', '../assets/'],
  ['zh-CN/subscribe.html', '../', '../assets/'],
  ['zh-CN/calendar-modern.html', '../', '../assets/'],
  ['zh-CN/intro.html', '../', '../assets/'],
  ['zh-CN/backup.html', '../', '../assets/'],
  ['en/index.html', '../', '../assets/'],
  ['en/subscribe.html', '../', '../assets/'],
  ['en/calendar-modern.html', '../', '../assets/'],
  ['en/intro.html', '../', '../assets/'],
  ['en/backup.html', '../', '../assets/']
];
pages.forEach(function ([page, prefix, assetPrefix]) {
  const html = read(page);
  assert.ok(html.includes('href="' + prefix + 'manifest.webmanifest"'), page + ' manifest');
  assert.ok(html.includes('href="' + assetPrefix + 'css/pwa.css"'), page + ' stylesheet');
  assert.ok(html.includes('src="' + assetPrefix + 'js/pwa-core.js"'), page + ' core script');
  assert.ok(html.includes('src="' + assetPrefix + 'js/pwa.js"'), page + ' pwa script');
});

// --- 新增高价值功能脚本接入与缓存清单 ---
['subscribe-plans.js', 'timezone-core.js', 'timezone-ui.js', 'contest-level.js', 'conflict-advisor.js'].forEach(function (name) {
  assert.ok(pwa.APP_SHELL.includes('./assets/js/' + name), 'missing from APP_SHELL: ' + name);
});
['zh-CN/index.html', 'en/index.html'].forEach(function (page) {
  const html = read(page);
  assert.ok(html.includes('js/contest-level.js'), page + ' level script');
  assert.ok(html.includes('js/conflict-advisor.js'), page + ' conflict advisor script');
  assert.ok(html.includes('js/timezone-core.js'), page + ' timezone script');
});
['zh-CN/subscribe.html', 'en/subscribe.html'].forEach(function (page) {
  const html = read(page);
  assert.ok(html.includes('js/subscribe-plans.js'), page + ' subscribe plans script');
  assert.ok(html.includes('js/timezone-core.js'), page + ' timezone script');
});

console.log('pwa tests passed');
