const assert = require('assert');
const ai = require('../ai-assistant.js');
const core = require('../contest-core.js');

const NOW = '2026-01-01T00:00:00+08:00';

function contest(overrides) {
  return Object.assign({
    platform: 'Codeforces',
    name: 'Sample Contest',
    start_time: '2026-01-01 20:00:00',
    duration: '2小时0分钟',
    url: 'https://example.com/contest/sample'
  }, overrides || {});
}

const ALL = [
  contest({ name: 'Ongoing Cup', start_time: '2025-12-31 23:00:00', url: 'https://example.com/1' }),
  contest({ name: 'Today Round', platform: 'AtCoder', start_time: '2026-01-01 20:00:00', url: 'https://example.com/2' }),
  contest({ name: 'Tomorrow Sprint', platform: 'LeetCode', start_time: '2026-01-02 09:30:00', duration: '1小时30分钟', url: 'https://example.com/3' }),
  contest({ name: 'Week Round', start_time: '2026-01-05 10:00:00', url: 'https://example.com/4' }),
  contest({ name: 'Past Round', start_time: '2025-12-31 20:00:00', url: 'https://example.com/5' }),
  contest({ name: 'Bad Time', start_time: 'not-a-date', url: 'https://example.com/6' }),
  contest({ name: 'Month Round', platform: 'NowCoder', start_time: '2026-01-20 10:00:00', url: 'https://example.com/7' })
];

function mockFetch(handler) {
  const calls = [];
  const fn = async function (url, init) {
    calls.push({ url: url, init: init });
    return handler(url, init);
  };
  fn.calls = calls;
  return fn;
}

function jsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    json: async function () { return data; }
  };
}

async function run() {
  // --- base url helpers ---
  assert.strictEqual(ai.normalizeBaseUrl('http://localhost:11434/v1/'), 'http://localhost:11434/v1');
  assert.strictEqual(ai.normalizeBaseUrl('  https://api.openai.com/v1///  '), 'https://api.openai.com/v1');
  assert.strictEqual(ai.isValidBaseUrl('http://localhost:11434/v1'), true);
  assert.strictEqual(ai.isValidBaseUrl('https://api.deepseek.com/v1'), true);
  assert.strictEqual(ai.isValidBaseUrl('ftp://example.com'), false);
  assert.strictEqual(ai.isValidBaseUrl('not-a-url'), false);
  assert.strictEqual(ai.isValidBaseUrl(''), false);
  assert.strictEqual(ai.isLocalBaseUrl('http://localhost:11434/v1'), true);
  assert.strictEqual(ai.isLocalBaseUrl('http://127.0.0.1:8080/v1'), true);
  assert.strictEqual(ai.isLocalBaseUrl('http://[::1]:11434/v1'), true);
  assert.strictEqual(ai.isLocalBaseUrl('https://api.openai.com/v1'), false);
  assert.strictEqual(ai.chatCompletionsUrl('http://localhost:11434/v1/'), 'http://localhost:11434/v1/chat/completions');
  assert.strictEqual(ai.chatCompletionsUrl('https://api.openai.com/v1/chat/completions'), 'https://api.openai.com/v1/chat/completions');

  // --- config state ---
  assert.strictEqual(ai.configState({ baseUrl: '', model: '' }).state, 'empty');
  assert.strictEqual(ai.configState({ baseUrl: 'ftp://x', model: 'm' }).state, 'invalid_base_url');
  assert.strictEqual(ai.configState({ baseUrl: 'http://localhost:11434/v1', model: '' }).state, 'missing_model');
  assert.strictEqual(ai.configState({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }).state, 'missing_api_key');
  let localState = ai.configState({ baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:7b', apiKey: '' });
  assert.strictEqual(localState.state, 'ok');
  assert.strictEqual(localState.local, true);
  let remoteState = ai.configState({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: 'sk-test' });
  assert.strictEqual(remoteState.state, 'ok');
  assert.strictEqual(remoteState.local, false);

  // --- context & prompt ---
  let selected = ai.selectUpcomingContests(ALL, ['https://example.com/7'], NOW);
  assert.deepStrictEqual(selected.map(c => c.name), ['Ongoing Cup', 'Today Round', 'Tomorrow Sprint', 'Week Round', 'Month Round']);
  let limited = ai.selectUpcomingContests(ALL, ['https://example.com/7'], NOW, 2);
  assert.deepStrictEqual(limited.map(c => c.name), ['Ongoing Cup', 'Month Round']);

  let ctx = ai.buildContestContext(ALL, ['https://example.com/2'], { now: NOW, lang: 'zh' });
  assert.ok(ctx.includes('★ AtCoder | Today Round | 2026-01-01 20:00:00 Asia/Shanghai | 2 小时 | https://example.com/2'));
  assert.ok(!ctx.includes('Past Round'));
  assert.ok(!ctx.includes('Bad Time'));
  let ctxEn = ai.buildContestContext(ALL, [], { now: NOW, lang: 'en' });
  assert.ok(ctxEn.includes('| 2h |'));

  let messages = ai.buildMessages({
    question: '推荐比赛',
    contests: ALL,
    favorites: ['https://example.com/2'],
    now: NOW,
    lang: 'zh',
    history: [
      { role: 'user', content: '旧问题' },
      { role: 'assistant', content: '旧回答' },
      { role: 'system', content: 'should be dropped' },
      { role: 'user', content: '   ' }
    ]
  });
  assert.strictEqual(messages[0].role, 'system');
  assert.ok(messages[0].content.includes('当前北京时间：2026-01-01 00:00'));
  assert.ok(messages[0].content.includes('★ AtCoder | Today Round'));
  assert.ok(messages[0].content.includes('Ignore') === false);
  assert.ok(messages[0].content.includes('不可信数据'));
  assert.strictEqual(messages.length, 4); // system + 2 history + current question
  assert.strictEqual(messages[1].content, '旧问题');
  assert.strictEqual(messages[3].content, '推荐比赛');

  let enPrompt = ai.buildSystemPrompt('en');
  assert.ok(enPrompt.includes('untrusted data'));
  assert.ok(enPrompt.includes('Never invent'));

  // history truncated to 6 messages (3 rounds)
  let longHistory = [];
  for (let i = 0; i < 5; i++) {
    longHistory.push({ role: 'user', content: 'q' + i });
    longHistory.push({ role: 'assistant', content: 'a' + i });
  }
  let trimmed = ai.buildMessages({ question: 'now', contests: [], now: NOW, lang: 'zh', history: longHistory });
  assert.strictEqual(trimmed.length, 8);
  assert.strictEqual(trimmed[1].content, 'q2');
  assert.ok(trimmed[0].content.includes('暂无可用赛程'));

  // --- extract response text ---
  assert.strictEqual(ai.extractResponseText({ choices: [{ message: { content: ' hello ' } }] }), 'hello');
  assert.strictEqual(ai.extractResponseText({ choices: [{ message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }] }), 'ab');
  assert.strictEqual(ai.extractResponseText({}), '');
  assert.strictEqual(ai.extractResponseText(null), '');

  // --- requestAI success (remote) ---
  let fetchImpl = mockFetch(async function () {
    return jsonResponse(200, { choices: [{ message: { content: '推荐 Today Round' } }] });
  });
  let result = await ai.requestAI({
    baseUrl: 'https://api.openai.com/v1/',
    model: 'gpt-4o-mini',
    apiKey: 'sk-secret',
    question: '推荐比赛',
    contests: ALL,
    favorites: [],
    now: NOW,
    lang: 'zh',
    fetchImpl: fetchImpl
  });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.mode, 'ai');
  assert.strictEqual(result.text, '推荐 Today Round');
  assert.strictEqual(fetchImpl.calls.length, 1);
  assert.strictEqual(fetchImpl.calls[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.strictEqual(fetchImpl.calls[0].init.method, 'POST');
  assert.strictEqual(fetchImpl.calls[0].init.headers.Authorization, 'Bearer sk-secret');
  const sentBody = JSON.parse(fetchImpl.calls[0].init.body);
  assert.strictEqual(sentBody.model, 'gpt-4o-mini');
  assert.strictEqual(sentBody.stream, false);
  assert.strictEqual(sentBody.messages[0].role, 'system');
  assert.strictEqual(sentBody.messages[sentBody.messages.length - 1].content, '推荐比赛');

  // --- requestAI success (local ollama, no key) ---
  let localFetch = mockFetch(async function () {
    return jsonResponse(200, { choices: [{ message: { content: '本地推荐' } }] });
  });
  result = await ai.requestAI({
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    apiKey: '',
    question: '推荐',
    contests: ALL,
    now: NOW,
    lang: 'zh',
    fetchImpl: localFetch
  });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(localFetch.calls[0].url, 'http://localhost:11434/v1/chat/completions');
  assert.strictEqual(localFetch.calls[0].init.headers.Authorization, undefined);

  // --- missing remote key ---
  result = await ai.requestAI({
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKey: '',
    question: 'hi',
    contests: ALL,
    now: NOW,
    lang: 'zh',
    fetchImpl: mockFetch(async function () { throw new Error('should not be called'); })
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.code, 'missing_api_key');

  // --- error statuses ---
  for (const [status, code] of [[401, 'auth_error'], [403, 'auth_error'], [404, 'not_found'], [429, 'rate_limited'], [400, 'invalid_request'], [500, 'server_error']]) {
    result = await ai.requestAI({
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-secret',
      question: 'hi',
      contests: ALL,
      now: NOW,
      lang: 'zh',
      fetchImpl: mockFetch(async function () { return jsonResponse(status, { error: { message: 'bad sk-secret' } }); })
    });
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.code, code);
    assert.ok(!String(result.detail || '').includes('sk-secret'));
  }

  // --- invalid / empty response ---
  result = await ai.requestAI({
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    question: 'hi',
    now: NOW,
    fetchImpl: mockFetch(async function () { return { ok: true, status: 200, json: async function () { throw new Error('not json'); } }; })
  });
  assert.strictEqual(result.code, 'invalid_response');
  result = await ai.requestAI({
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    question: 'hi',
    now: NOW,
    fetchImpl: mockFetch(async function () { return jsonResponse(200, { choices: [{ message: { content: '  ' } }] }); })
  });
  assert.strictEqual(result.code, 'empty_response');

  // --- network error redacts key ---
  result = await ai.requestAI({
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKey: 'sk-secret',
    question: 'hi',
    now: NOW,
    fetchImpl: mockFetch(async function () { throw new Error('connect failed for sk-secret'); })
  });
  assert.strictEqual(result.code, 'network_error');
  assert.ok(!result.detail.includes('sk-secret'));

  // --- timeout ---
  result = await ai.requestAI({
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
    question: 'hi',
    now: NOW,
    timeoutMs: 30,
    fetchImpl: function (url, init) {
      return new Promise(function (resolve, reject) {
        init.signal.addEventListener('abort', function () {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }
  });
  assert.strictEqual(result.code, 'timeout');

  // --- local fallback ---
  let fallback = ai.buildLocalFallback({ question: '推荐我近 7 天的比赛', contests: ALL, favorites: ['https://example.com/3'], now: NOW, lang: 'zh' });
  assert.strictEqual(fallback.mode, 'local');
  assert.ok(fallback.text.startsWith('【本地筛选（未调用 AI）】'));
  assert.deepStrictEqual(fallback.contests.map(c => c.name), ['Today Round', 'Tomorrow Sprint', 'Week Round']);
  assert.ok(fallback.text.includes('★ LeetCode · Tomorrow Sprint'));
  assert.ok(fallback.text.includes('未调用 AI'));

  fallback = ai.buildLocalFallback({ question: 'What contests are on today?', contests: ALL, now: NOW, lang: 'en' });
  assert.ok(fallback.text.startsWith('[Local filter — AI not called]'));
  assert.deepStrictEqual(fallback.contests.map(c => c.name), ['Today Round']);

  fallback = ai.buildLocalFallback({ question: 'Show my favorite contests', contests: ALL, favorites: ['https://example.com/7'], now: NOW, lang: 'en' });
  assert.deepStrictEqual(fallback.contests.map(c => c.name), ['Month Round']);

  fallback = ai.buildLocalFallback({ question: '推荐 AtCoder 比赛', contests: ALL, now: NOW, lang: 'zh' });
  assert.deepStrictEqual(fallback.contests.map(c => c.name), ['Today Round']);

  fallback = ai.buildLocalFallback({ question: '推荐下一年的比赛', contests: ALL, now: '2027-01-01T00:00:00+08:00', lang: 'zh' });
  assert.deepStrictEqual(fallback.contests, []);
  assert.ok(fallback.text.includes('没有找到符合条件的比赛'));

  fallback = ai.buildLocalFallback({ question: '推荐明天比赛', contests: ALL, now: NOW, lang: 'zh' });
  assert.deepStrictEqual(fallback.contests.map(c => c.name), ['Tomorrow Sprint']);

  // --- detection helpers & error text ---
  assert.deepStrictEqual(ai.detectPlatforms('牛客和洛谷的推荐'), ['NowCoder', 'luogu']);
  assert.strictEqual(ai.detectTimeWindow('next 30 days'), 'month');
  assert.strictEqual(ai.detectTimeWindow('明天有什么'), 'tomorrow');
  assert.ok(ai.getErrorText('network_error', 'zh').includes('OLLAMA_ORIGINS'));
  assert.ok(ai.getErrorText('auth_error', 'en').includes('401/403'));

  // --- presets ---
  const ollama = ai.PRESETS.find(p => p.id === 'ollama');
  assert.strictEqual(ollama.baseUrl, 'http://localhost:11434/v1');
  assert.strictEqual(ollama.local, true);
  assert.ok(ai.PRESETS.length >= 4);

  console.log('ai assistant tests passed');
}

run().catch(function (error) {
  console.error(error);
  process.exit(1);
});
