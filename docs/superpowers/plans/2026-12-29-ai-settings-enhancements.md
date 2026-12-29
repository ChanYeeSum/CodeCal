# AI 助手设置面板增强 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI 助手设置面板增加「拉取模型列表」（下拉选择）+「测试连接」（最小 chat 请求验证）两个能力。

**Architecture:** `ai-assistant.js` 新增 4 个纯函数（URL 构建 / models 解析 / 测试请求体 / 测试结果文案），Node 可测；设置面板模型字段在拉取成功后切换为 select + 「自定义…」回退；测试按钮复用既有 `requestAI` 路径。

**Tech Stack:** UMD JS（双导出）、原生 fetch、Node 原生 assert 测试

**Spec:** `docs/superpowers/specs/2026-12-29-ai-settings-enhancements-design.md`

## Global Constraints

- 沿用现有 UMD 双导出（module.exports + root.CodeCalAI）与 I18N zh/en 对称
- 无新依赖；fetch 实现复用现有（含 AbortController 超时、Key 头）
- 拉取/测试期间按钮禁用防重复点击
- 拉取失败或列表为空时回退为纯文本输入，不阻塞用户
- 测试请求最小化：一条「回复 OK」对话，不带赛程上下文

## Review Focus

- **models 端点异常结构**：payload 无 data / data 非数组 / 条目非字符串 → 回退空列表
- **测试按钮与发送消息共用错误映射**：401/404/429/超时文案一致
- **select → 自定义回退**：选「自定义…」后文本输入出现且值可编辑
- **本地 Ollama 无需 Key 也可拉取/测试**（configState local 分支）
- **未配置接口时点按钮**：与发送消息一致的提前校验提示

---

### Task 1: 纯函数层 + 测试

**Files:**
- Modify: `assets/js/ai-assistant.js`
- Test: `tests/test_ai_assistant.js`

**Interfaces:**

Produces:
```js
ai.buildModelsUrl(baseUrl)      // 'https://x/v1' → 'https://x/v1/models'
ai.parseModelsPayload(payload)  // {data: [{id: 'gpt-4o-mini'}]} → ['gpt-4o-mini']
ai.buildTestMessages(lang)      // → { system: '...', user: '...' }
ai.testResultToText(result, lang, extra) // result={ok:true} → 成功文案；失败码 → getErrorText 映射
```

- [ ] **Step 1: Write the failing test**

Append to `tests/test_ai_assistant.js` inside `run()` before the final section:

```js
  // --- buildModelsUrl ---
  assert.strictEqual(ai.buildModelsUrl('https://api.openai.com/v1'), 'https://api.openai.com/v1/models');
  assert.strictEqual(ai.buildModelsUrl('https://api.openai.com/v1/'), 'https://api.openai.com/v1/models');
  assert.strictEqual(ai.buildModelsUrl('  http://localhost:11434/v1  '), 'http://localhost:11434/v1/models');
  assert.strictEqual(ai.buildModelsUrl(''), '');
  assert.strictEqual(ai.buildModelsUrl(null), '');

  // --- parseModelsPayload ---
  assert.deepStrictEqual(ai.parseModelsPayload({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }] }), ['gpt-4o-mini', 'gpt-4o']);
  assert.deepStrictEqual(ai.parseModelsPayload({ data: [{ id: 'qwen2.5:7b' }] }), ['qwen2.5:7b']);
  assert.deepStrictEqual(ai.parseModelsPayload({ data: [{ id: 'a' }, { foo: 1 }, { id: 'b' }] }), ['a', 'b']);
  assert.deepStrictEqual(ai.parseModelsPayload({ data: 'nope' }), []);
  assert.deepStrictEqual(ai.parseModelsPayload({}), []);
  assert.deepStrictEqual(ai.parseModelsPayload(null), []);
  assert.deepStrictEqual(ai.parseModelsPayload({ data: [{ id: 123 }, { id: null }] }), []);

  // --- buildTestMessages ---
  var zhTest = ai.buildTestMessages('zh');
  assert.ok(zhTest.system.length > 0);
  assert.ok(zhTest.user.indexOf('OK') !== -1);
  var enTest = ai.buildTestMessages('en');
  assert.ok(enTest.system.length > 0);
  assert.ok(enTest.user.indexOf('OK') !== -1);

  // --- testResultToText ---
  assert.ok(ai.testResultToText({ ok: true }, 'zh').indexOf('测试通过') !== -1);
  assert.ok(ai.testResultToText({ ok: true }, 'en').indexOf('passed') !== -1 ||
    ai.testResultToText({ ok: true }, 'en').indexOf('OK') !== -1);
  var failText = ai.testResultToText({ ok: false, code: 'auth_error' }, 'zh');
  assert.ok(failText.indexOf('API Key') !== -1);
  var timeoutText = ai.testResultToText({ ok: false, code: 'timeout' }, 'en');
  assert.ok(timeoutText.toLowerCase().indexOf('timed out') !== -1 || timeoutText.toLowerCase().indexOf('timeout') !== -1);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/test_ai_assistant.js`
Expected: FAIL on `ai.buildModelsUrl is not a function`

- [ ] **Step 3: Implement pure functions in `assets/js/ai-assistant.js`**

Inside the module (before the `// -------------------- Browser UI --------------------` section), add:

```js
  function buildModelsUrl(baseUrl) {
    var base = normalizeBaseUrl(baseUrl);
    if (!base) return '';
    if (/\/models$/i.test(base)) return base;
    return base + '/models';
  }

  function parseModelsPayload(payload) {
    if (!payload || typeof payload !== 'object') return [];
    var data = payload.data;
    if (!Array.isArray(data)) return [];
    var ids = [];
    data.forEach(function (item) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
        ids.push(item.id);
      }
    });
    return ids;
  }

  function buildTestMessages(lang) {
    var en = isEnglish(lang);
    return {
      system: en
        ? 'You are a connection test. Reply with exactly the word OK and nothing else.'
        : '你是一个连接测试。只回复 OK 两个字，除此之外不要输出任何内容。',
      user: en ? 'Reply OK.' : '请回复 OK。'
    };
  }

  function testResultToText(result, lang, extra) {
    extra = extra || {};
    if (result && result.ok) {
      var model = trimStr(result.model);
      var tip = isEnglish(lang)
        ? 'Test passed ✓ Model ' + (model || 'unknown') + ' is ready.'
        : '测试通过 ✓ 模型 ' + (model || '未知') + ' 可用。';
      return tip;
    }
    var code = result && result.code ? result.code : 'http_error';
    return getErrorText(code, lang, { status: extra.status, detail: extra.detail });
  }
```

Export them in the module's return block (add after `getErrorText`):

```js
    buildModelsUrl: buildModelsUrl,
    parseModelsPayload: parseModelsPayload,
    buildTestMessages: buildTestMessages,
    testResultToText: testResultToText,
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/test_ai_assistant.js`
Expected: PASS → `ai assistant tests passed`

- [ ] **Step 5: Commit**

```bash
git add assets/js/ai-assistant.js tests/test_ai_assistant.js
git commit -m "feat: add pure helpers for model list fetch and connection test"
```

---

### Task 2: I18N 文案补齐

**Files:**
- Modify: `assets/js/ai-assistant.js`

**Interfaces:**

Consumes: none new. Produces: I18N keys used by Task 3:
- `zh.modelsLabel` `zh.fetchModels` `zh.fetchingModels` `zh.fetchFailed`(code)
- `zh.testConnection` `zh.testingConnection` `zh.testConnected` `zh.testFailed`(code)
- `en.*` mirror for each

- [ ] **Step 1: Add I18N keys**

In `assets/js/ai-assistant.js` I18N object, extend both `zh` and `en`:

zh additions (after `presetApplied`):
```js
      modelsLabel: '模型',
      fetchModels: '拉取模型列表',
      fetchingModels: '拉取中…',
      fetchFailed: '拉取模型失败：',
      testConnection: '测试连接',
      testingConnection: '测试中…',
      testConnected: '测试通过 ✓',
      testFailed: '测试失败：'
```

en additions (after `presetApplied`):
```js
      modelsLabel: 'Model',
      fetchModels: 'Fetch models',
      fetchingModels: 'Fetching…',
      fetchFailed: 'Failed to fetch models: ',
      testConnection: 'Test connection',
      testingConnection: 'Testing…',
      testConnected: 'Test passed ✓',
      testFailed: 'Test failed: '
```

- [ ] **Step 2: Snapshot check**

Run: `node -e "const m = require('./assets/js/ai-assistant.js'); const s = require('fs').readFileSync('assets/js/ai-assistant.js','utf8'); ['modelsLabel','fetchModels','fetchingModels','fetchFailed','testConnection','testingConnection','testConnected','testFailed'].forEach(k => { if (!s.includes(k + ':')) throw new Error('missing ' + k); }); console.log('i18n keys present');" `
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add assets/js/ai-assistant.js
git commit -m "feat: add zh/en strings for model fetch and test UI"
```

---

### Task 3: 设置面板 UI 改造

**Files:**
- Modify: `assets/js/ai-assistant.js`

**Interfaces:**

Consumes: Task 1 pure functions, Task 2 I18N keys.

Produces (inside `init()` closure): state vars `fetchedModels` (array), `modelSelectMode` (bool), `busyAction` ('' | 'fetch' | 'test'); DOM refs `modelSelectWrap`, `modelSelect`, `customModelWrap`, `fetchModelsBtn`, `testConnectionBtn`.

- [ ] **Step 1: Extend settings panel markup**

In `init()`, inside the `overlay.innerHTML = [...]` array, extend the settings body: replace the model field `<label class="ai-field">...<input id="ai-model" ...></label>` block with:

```html
        '<label class="ai-field"><span id="ai-model-label"></span>',
        '  <span class="ai-model-controls">',
        '    <select id="ai-model-select" class="ai-model-select" hidden></select>',
        '    <input id="ai-model-custom" type="text" spellcheck="false" autocomplete="off" placeholder="gpt-4o-mini" hidden>',
        '  </span>',
        '  <span id="ai-model-fallback-hint" hidden></span>',
        '</label>',
        '<div class="ai-settings-actions">',
        '  <button type="button" class="ai-secondary-btn" id="ai-fetch-models"></button>',
        '  <button type="button" class="ai-secondary-btn" id="ai-test-connection"></button>',
        '</div>',
```

- [ ] **Step 2: Add DOM refs + state**

In the `el = {...}` block add:

```js
      modelSelect: overlay.querySelector('#ai-model-select'),
      modelCustom: overlay.querySelector('#ai-model-custom'),
      fetchModelsBtn: overlay.querySelector('#ai-fetch-models'),
      testConnectionBtn: overlay.querySelector('#ai-test-connection'),
```

In the `var memoryConfig = {...}` area add:

```js
    var fetchedModels = [];
    var modelSelectMode = false;
    var busyAction = '';
```

- [ ] **Step 3: Wire i18n labels and initial states**

After the existing `setText('#ai-model-label', t.model);` add:

```js
    el.modelSelect.hidden = true;
    el.modelCustom.hidden = true;
    el.fetchModelsBtn.textContent = t.fetchModels;
    el.testConnectionBtn.textContent = t.testConnection;
```

- [ ] **Step 3b: Update `currentConfig` and `syncForm` to read the new controls**

`currentConfig()` currently reads `el.model.value` — after the markup change this element no longer exists. Replace its body with:

```js
    function currentConfig() {
      return {
        baseUrl: normalizeBaseUrl(el.base.value),
        model: modelSelectMode ? (el.modelSelect.value === '__custom__' ? trimStr(el.modelCustom.value) : trimStr(el.modelSelect.value)) : trimStr(el.modelCustom.value),
        apiKey: trimStr(el.key.value)
      };
    }
```

And in `syncForm()`, replace the line `el.model.value = memoryConfig.model;` with:

```js
      applyModelUi();
```

(`applyModelUi` reads `currentConfig()` which now reads the new controls; calling it after base/key sync keeps the select in sync.)

- [ ] **Step 4: Add fetch/test action handlers**

Inside `init()` closure, after `saveSettings` definition, add:

```js
    function setBusyAction(action) {
      busyAction = action;
      el.fetchModelsBtn.disabled = !!action && action !== 'fetch';
      el.testConnectionBtn.disabled = !!action && action !== 'test';
      el.fetchModelsBtn.textContent = action === 'fetch' ? t.fetchingModels : t.fetchModels;
      el.testConnectionBtn.textContent = action === 'test' ? t.testingConnection : t.testConnection;
    }

    function applyModelUi() {
      var cfg = currentConfig();
      if (fetchedModels.length) {
        modelSelectMode = true;
        el.modelSelect.innerHTML = '';
        fetchedModels.forEach(function (id) {
          var opt = document.createElement('option');
          opt.value = id;
          opt.textContent = id;
          el.modelSelect.appendChild(opt);
        });
        var custom = document.createElement('option');
        custom.value = '__custom__';
        custom.textContent = t.customPreset;
        el.modelSelect.appendChild(custom);
        if (cfg.model && fetchedModels.indexOf(cfg.model) === -1) {
          el.modelSelect.value = '__custom__';
          el.modelCustom.hidden = false;
          el.modelCustom.value = cfg.model;
        } else {
          el.modelSelect.value = cfg.model || fetchedModels[0];
          el.modelCustom.hidden = true;
          el.modelCustom.value = el.modelSelect.value;
        }
        el.modelSelect.hidden = false;
      } else {
        modelSelectMode = false;
        el.modelSelect.hidden = true;
        el.modelCustom.hidden = false;
        el.modelCustom.value = cfg.model;
      }
    }

    el.modelSelect.addEventListener('change', function () {
      if (el.modelSelect.value === '__custom__') {
        el.modelCustom.hidden = false;
        el.modelCustom.value = '';
      } else {
        el.modelCustom.hidden = true;
        el.modelCustom.value = el.modelSelect.value;
      }
    });

    el.fetchModelsBtn.addEventListener('click', async function () {
      if (busyAction) return;
      saveSettings(false);
      var cfg = currentConfig();
      var state = configState(cfg);
      if (state.state === 'invalid_base_url' || state.state === 'empty') {
        setNotice(getErrorText('invalid_base_url', lang), 'error');
        return;
      }
      if (state.state === 'missing_model') {
        setNotice(getErrorText('missing_model', lang), 'error');
        return;
      }
      if (state.state === 'missing_api_key') {
        setNotice(getErrorText('missing_api_key', lang), 'error');
        return;
      }
      setBusyAction('fetch');
      var fetchImpl = typeof fetch === 'function' ? fetch : null;
      try {
        var response = await fetchImpl(buildModelsUrl(cfg.baseUrl), {
          headers: cfg.apiKey ? { Authorization: 'Bearer ' + cfg.apiKey } : {}
        });
        var data = null;
        try { data = await response.json(); } catch (e) { data = null; }
        if (!response.ok) {
          var code = response.status === 401 || response.status === 403 ? 'auth_error'
            : response.status === 404 ? 'not_found'
            : response.status === 429 ? 'rate_limited'
            : response.status >= 500 ? 'server_error' : 'http_error';
          setNotice(t.fetchFailed + testResultToText({ ok: false, code: code }, lang, { status: response.status }), 'error');
          return;
        }
        fetchedModels = parseModelsPayload(data);
        if (!fetchedModels.length) {
          setNotice(t.fetchFailed + (isEnglish(lang) ? ' no models returned.' : ' 未返回任何模型。'), 'error');
          return;
        }
        applyModelUi();
        setNotice(t.presetApplied + fetchedModels.length + (isEnglish(lang) ? ' models fetched' : ' 个模型已拉取'), 'info');
      } catch (error) {
        setNotice(t.fetchFailed + getErrorText('network_error', lang), 'error');
      } finally {
        setBusyAction('');
      }
    });

    el.testConnectionBtn.addEventListener('click', async function () {
      if (busyAction) return;
      saveSettings(false);
      var cfg = currentConfig();
      var state = configState(cfg);
      if (state.state === 'invalid_base_url' || state.state === 'empty') {
        setNotice(getErrorText('invalid_base_url', lang), 'error');
        return;
      }
      if (state.state === 'missing_model') {
        setNotice(getErrorText('missing_model', lang), 'error');
        return;
      }
      if (state.state === 'missing_api_key') {
        setNotice(getErrorText('missing_api_key', lang), 'error');
        return;
      }
      setBusyAction('test');
      var result = await requestAI({
        baseUrl: cfg.baseUrl,
        model: cfg.model,
        apiKey: cfg.apiKey,
        question: buildTestMessages(lang).user,
        history: [],
        contests: [],
        favorites: [],
        now: Date.now(),
        lang: lang,
        fetchImpl: typeof fetch === 'function' ? fetch : undefined
      });
      setBusyAction('');
      if (result.ok) {
        setNotice(testResultToText({ ok: true, model: cfg.model }, lang), 'ok');
      } else {
        setNotice(t.testFailed + testResultToText(result, lang, { status: result.status, detail: result.detail }), 'error');
      }
    });
```

- [ ] **Step 5: Call applyModelUi on panel open**

In `openPanel()`, after `updateMode();`, add:

```js
      applyModelUi();
```

- [ ] **Step 6: Add CSS**

Append to `assets/css/ai-assistant.css`:

```css
.ai-model-controls {
    display: flex;
    gap: 8px;
    align-items: center;
}

.ai-model-select {
    flex: 1;
    min-width: 0;
    padding: 8px 10px;
    font-family: inherit;
    font-size: 0.85rem;
    color: var(--text-color, #1e293b);
    background: var(--card-background, #fff);
    border: 2px solid var(--border-color, #1e293b);
    border-radius: 6px;
}

.ai-model-select:focus-visible {
    outline: 3px solid var(--accent-color, #4f46e5);
    outline-offset: 2px;
}

.ai-settings-actions {
    display: flex;
    gap: 8px;
    margin: 10px 0;
}

.ai-settings-actions .ai-secondary-btn {
    flex: 1;
    padding: 7px 10px;
    font-size: 0.8rem;
}
```

- [ ] **Step 7: Snapshot check**

Run: `node -e "const s = require('fs').readFileSync('assets/js/ai-assistant.js','utf8'); ['ai-fetch-models','ai-test-connection','ai-model-select','applyModelUi','buildModelsUrl'].forEach(k => { if (s.indexOf(k) === -1) throw new Error('missing ' + k); }); ['#ai-model-select','ai-settings-actions'].forEach(k => { if (require('fs').readFileSync('assets/css/ai-assistant.css','utf8').indexOf(k) === -1) throw new Error('missing css ' + k); }); console.log('wired ok');"`
Expected: PASS

- [ ] **Step 8: Run full test suite**

Run all 14 test files.
Expected: ALL PASS.

- [ ] **Step 9: Commit**

```bash
git add assets/js/ai-assistant.js assets/css/ai-assistant.css
git commit -m "feat: add model list fetch dropdown and connection test to AI settings"
```

---

### Task 4: 浏览器验证 + 双语检查

**Files:** none

- [ ] **Step 1: Local server + browser pass**

Start server, open `zh-CN/index.html`, click the AI entry button, then in settings panel:
- verify fetch/test buttons render with correct zh labels
- verify test button with empty config shows the invalid_base_url notice (no request fired)
- switch to Ollama preset, click fetch → with no Ollama running, notice shows network error and text input remains
- switch to a fake remote URL → test shows auth_error text

Open `en/index.html` → same flow with English labels.

- [ ] **Step 2: Bilingual snapshot check**

```bash
node -e "const s=require('fs').readFileSync('assets/js/ai-assistant.js','utf8'); ['拉取模型列表','测试连接','拉取中…','测试中…'].forEach(k=>{if(s.indexOf(k)===-1)throw new Error('missing zh '+k)}); ['Fetch models','Test connection','Fetching…','Testing…'].forEach(k=>{if(s.indexOf(k)===-1)throw new Error('missing en '+k)}); console.log('bilingual ok');"
```
Expected: PASS

- [ ] **Step 3: Final full suite run**

Run all 14 test files.
Expected: ALL PASS.

- [ ] **Step 4: Commit**

```bash
git commit --allow-empty -m "chore: verification pass for AI settings enhancements"
```
