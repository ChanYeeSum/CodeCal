const assert = require('assert');
const share = require('../assets/js/calendar-share.js');

const NOW_KEY = '2026-01-01';

// ---- defaultState ----
let def = share.defaultState({ date: NOW_KEY });
assert.strictEqual(def.view, 'dayGridMonth');
assert.strictEqual(def.date, NOW_KEY);
assert.strictEqual(def.platform, 'all');
def = share.defaultState();
assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(def.date), 'today key should be YYYY-MM-DD');

// ---- 合法状态往返 ----
const state = { view: 'timeGridWeek', date: '2026-03-15', platform: 'Codeforces' };
let parsed = share.parseState(share.buildShareQuery(state), { date: NOW_KEY });
assert.deepStrictEqual(parsed, state);

parsed = share.parseState('view=timeGridDay&date=2026-03-15&platform=luogu', { date: NOW_KEY });
assert.deepStrictEqual(parsed, { view: 'timeGridDay', date: '2026-03-15', platform: 'luogu' });

// 参数顺序稳定
assert.strictEqual(share.buildShareQuery(state), 'view=timeGridWeek&date=2026-03-15&platform=Codeforces');

// ---- 非法回退默认 ----
parsed = share.parseState('view=bogusView&date=2026-03-15&platform=Codeforces', { date: NOW_KEY });
assert.strictEqual(parsed.view, 'dayGridMonth');

parsed = share.parseState('date=2026-02-30', { date: NOW_KEY }); // 不存在的日期
assert.strictEqual(parsed.date, NOW_KEY);
parsed = share.parseState('date=2026-13-01', { date: NOW_KEY });
assert.strictEqual(parsed.date, NOW_KEY);
parsed = share.parseState('date=2026-3-5', { date: NOW_KEY }); // 非零填充
assert.strictEqual(parsed.date, NOW_KEY);
parsed = share.parseState('date=<script>', { date: NOW_KEY });
assert.strictEqual(parsed.date, NOW_KEY);

parsed = share.parseState('platform=UnknownPlatform', { date: NOW_KEY });
assert.strictEqual(parsed.platform, 'all');

// 空查询 → 默认
parsed = share.parseState('', { date: NOW_KEY });
assert.deepStrictEqual(parsed, { view: 'dayGridMonth', date: NOW_KEY, platform: 'all' });

parsed = share.parseState(null, { date: NOW_KEY });
assert.deepStrictEqual(parsed, { view: 'dayGridMonth', date: NOW_KEY, platform: 'all' });

// 重复参数：URLSearchParams.get 取第一个
parsed = share.parseState('view=timeGridDay&view=dayGridMonth', { date: NOW_KEY });
assert.strictEqual(parsed.view, 'timeGridDay');

// ---- favorites 不进入输出 ----
const withFavorites = { view: 'timeGridDay', date: '2026-03-15', platform: 'all', favorites: ['u1', 'u2'] };
const q = share.buildShareQuery(withFavorites);
assert.ok(!q.includes('favorites'));
assert.ok(!q.includes('u1'));
assert.ok(!q.includes('u2'));

// ---- buildShareUrl 保留路径 / hash / 无关参数 ----
let url = share.buildShareUrl('calendar-modern.html?foo=bar#section', state);
assert.strictEqual(url, 'calendar-modern.html?foo=bar&view=timeGridWeek&date=2026-03-15&platform=Codeforces#section');

url = share.buildShareUrl('https://example.com/cal.html?x=1', state);
assert.strictEqual(url, 'https://example.com/cal.html?x=1&view=timeGridWeek&date=2026-03-15&platform=Codeforces');

// 覆盖已有分享参数
url = share.buildShareUrl('calendar-modern.html?view=dayGridMonth&date=2026-01-01&platform=all&keep=1', state);
assert.strictEqual(url, 'calendar-modern.html?keep=1&view=timeGridWeek&date=2026-03-15&platform=Codeforces');

// 相对路径带目录
url = share.buildShareUrl('zh-CN/calendar-modern.html', state);
assert.strictEqual(url, 'zh-CN/calendar-modern.html?view=timeGridWeek&date=2026-03-15&platform=Codeforces');

// 特殊字符编码安全（URLSearchParams 将空格规范化为 +）
const odd = share.buildShareUrl('calendar-modern.html?q=a%20b&h=1#hash%20x', state);
assert.ok(odd.includes('q=a+b'), odd);
assert.ok(odd.includes('#hash%20x'), odd);

// 真正非法的 href 原样返回
assert.strictEqual(share.buildShareUrl('http://[invalid', state), 'http://[invalid');

console.log('calendar-share: all assertions passed');
