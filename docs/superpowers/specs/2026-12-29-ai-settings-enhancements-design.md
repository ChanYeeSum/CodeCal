# AI 助手设置面板增强：模型列表拉取 + 连接测试 设计文档

日期：2026-12-29

## 意图与动机

当前 AI 助手设置面板要求用户手工填写 Base URL + 模型名 + API Key。常见痛点：
- 模型名常常要与平台对齐，输错一个字请求就 404/400
- 不知道配置是否真的可用，要发一条真实问题才知道挂没挂

增强两点：
1. **拉取模型列表**：一键从 `{Base URL}/models` 拉取该接口支持的模型（含本地 Ollama），
   模型名改为下拉选择，并保留「自定义…」回退输入
2. **测试连接**：一键发一条最短 chat 请求（「回复 OK」），验证 endpoint + Key + 模型
   真实可用，失败时给出与真实请求一致的具体错误

## 目标

- 用户不再需要背模型名；换预设接口后点一下「拉取模型」即可
- 配置完立即自检，避免「保存了才发现打不通」
- 本地 Ollama 同样支持（无需 Key）

## 非目标

- 不做自动定期刷新模型列表（每次点按钮拉取，保证拿最新）
- 不缓存模型列表到 localStorage（Key 无关的公开数据，但保持简单，请求时现拉）
- 不改变 AI 请求协议、流式输出、错误码映射

## 约束

- 沿用现有 UMD 双导出 + I18N + localStorage/sessionStorage 模式，无新依赖
- 测试按钮只发一条对话请求，不带赛程上下文，最小化 Token 与副作用
- 模型列表为空或拉取失败时，行为回退为纯文本输入（不阻塞用户）
- 双语 I18N 补齐

## 实现方式

### 纯函数层（Node 可测）

- `buildModelsUrl(baseUrl)` → `baseUrl + '/models'`（规范化末尾斜杠）
- `parseModelsPayload(payload)` → `[{id, ownedBy?}]` 数组；容忍 `data` 缺失/非数组/条目非字符串
- `buildTestMessages(lang)` → 最小 chat 请求体 messages：system 一句「只回复 OK」，
  user 一句「请回复 OK」；语言跟随面板
- `testResultToText(result, lang)` → 把 `requestAI` 风格的失败码映射为短文案
  （复用 `getErrorText` 的错误映射 + 一句「测试通过 ✓」成功文案）

### 浏览器 UI 层

设置面板 `<details class="ai-settings">` 内，模型字段区域改造：

```
[预设按钮行]
Base URL 输入
模型: [下拉 select]  ← fetch 成功后显示
       （select 选项 = 拉到的模型 + 「自定义…」）
       选择自定义时显示文本输入（原 input 保留）
[拉取模型按钮] [测试连接按钮]
API Key 输入
[保存设置]
```

状态机：
- 初始/未拉取：模型字段为文本输入（保持现有行为，无回退风险）
- 拉取成功：文本输入换为 select，值 = 第一个模型；select 底部有「自定义…」项
- 用户选「自定义…」：select 旁边出现文本输入，回退手工输入
- 拉取失败：保持文本输入 + 用 `setNotice` 显示具体错误（401 → Key 无效 等）

测试连接：
- 按钮触发 `requestAI({ question: '请回复 OK'（或 'Reply OK'） })` 走既有请求路径
- 成功：「测试通过 ✓ 模型 {model} 可用」
- 失败：按 `getErrorText` 显示既有错误映射（401/404/429/超时等），与原请求一致

### 交互细节

- 「拉取模型」使用与发送消息相同的 fetch 实现（含超时、Key 头）
- 拉取期间按钮禁用 + 文案「拉取中…」，防止重复点击
- 测试期间同样禁用按钮，文案「测试中…」
- 模型名变化（select 或文本）→ 不自动保存，与现有「保存设置」一致
- Key 为空且接口非本地时，拉取/测试都提前走 `configState` 校验并提示
  （与发送消息的既有行为一致）

### 数据流

```
[拉取模型] → buildModelsUrl → GET {base}/models →
  parseModelsPayload → 填充 select / 失败 → setNotice

[测试连接] → requestAI({ question: minimal }) →
  成功 → 「测试通过 ✓」 / 失败 → getErrorText
```

## 工作步骤

1. `ai-assistant.js` 加纯函数（4 个）+ I18N 文案（zh/en 各约 10 条）
2. Node 测试覆盖 4 个纯函数 + UI 状态机的可测部分（select 渲染由浏览器验证）
3. 设置面板 UI 改造（模型 select + 两按钮 + 状态文案）
4. 浏览器端到端验证：Ollama 预设下拉出现、失败回退、测试成功/失败文案
5. 全量测试 + 双语检查

## 待实现者决定

- 拉取模型 fetch 的超时复用 `DEFAULT_TIMEOUT`（30s）还是更短（建议复用，简单）
- select 的「自定义…」项 value 用空串还是 sentinel（建议空串 + v-if 切换）
