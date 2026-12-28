# CodeCal 2.0 实施计划

> 对应 PRD：`docs/PRD-v2.0.md`。目标是在不改变静态站点技术栈与数据管线的前提下，完成「决策工作台」升级并全量验证。

## 1. 原则

- **先定标准再写代码**：PRD 中的 FR 必须对应到实现或测试。
- **核心逻辑只写一次**：时间、状态、筛选、排序、ICS、Google 日历链接进入 `contest-core.js`，页面只负责展示与交互。
- **外科手术式修改**：沿用现有类名、变量与视觉风格；只追加必要样式；不改抓取/邮件/订阅源生成逻辑。
- **中英文同步、三页收藏同步**：每个功能同时覆盖 `zh-CN` 与 `en`，并覆盖列表/订阅/日历三页。
- **可回滚**：按模块提交式推进，每阶段有独立验证命令。

## 2. 任务拆分

### Phase 0 · 基线（完成）

- 跑通现有测试：抓取 10、邮件 11、订阅源 5、收藏 JS。
- 确认工作区已有改动：`.gitignore` 新增忽略 `IMPROVEMENT_PLAN_ROUND3.md`（用户改动，保留不动）。
- 输出 PRD 与计划。

### Phase 1 · 共享核心

| # | 任务 | 文件 | 验收 |
|---|------|------|------|
| 1.1 | 新增 UMD 核心模块：时长解析/格式化、开始时间解析、UTC 格式化 | `contest-core.js` | Node 可 `require`，浏览器挂载 `CodeCalCore` |
| 1.2 | 状态、倒计时、统计、筛选/排序、日期范围筛选 | `contest-core.js` | 固定 `now` 单测覆盖关键分支 |
| 1.3 | ICS 生成（转义/UTC/UID/双语描述）与 Google 日历链接 | `contest-core.js` | 单测断言文本与参数 |
| 1.4 | 新增 Node 测试并接入 CI | `tests/test_contest_core.js`、`.github/workflows/ci.yml` | `node tests/test_contest_core.js` 通过；CI 含步骤 |

### Phase 2 · 列表页 2.0

| # | 任务 | 文件 | 验收 |
|---|------|------|------|
| 2.1 | 引入核心与收藏脚本；头部 2.0 徽标、导航“关于” | `zh-CN/index.html`、`en/index.html` | 页面可加载脚本，导航完整 |
| 2.2 | 概览统计卡（进行中/今日/近 7 天/收藏）+ 点击筛选 | 同上 + `index.css` | 数字正确，点击切换对应筛选并高亮 |
| 2.3 | 时间窗口与排序控件；筛选逻辑改用核心 | 同上 | 平台/搜索/收藏/时间/排序叠加正确 |
| 2.4 | 卡片状态、倒计时、格式化时长、加入 Google 日历 | 同上 + `index.css` | 30 秒刷新倒计时；链接可在新窗口打开 |
| 2.5 | 导出当前筛选 .ics；无结果禁用；清除筛选完整 | 同上 | 导出内容与筛选结果一致 |
| 2.6 | 响应式与深浅色样式 | `index.css` | 768px 以下布局不溢出 |

### Phase 3 · 订阅页 2.0

| # | 任务 | 文件 | 验收 |
|---|------|------|------|
| 3.1 | 引入核心与收藏；增加收藏数量、从收藏导入、清空已选 | `zh-CN/subscribe.html`、`en/subscribe.html`、`index.css` | 导入后已选含收藏比赛且不重复；无收藏时禁用 |
| 3.2 | 搜索匹配名称与平台；日期筛选改用核心；文案改为 7 天/30 天 | 同上 | 日期边界与列表页一致 |
| 3.3 | 收藏比赛显示 ★；导出改用核心 ICS；保留文件名规则 | 同上 | 导出成功且文件名不变 |
| 3.4 | 样式与可访问性 | `index.css` | 按钮禁用态、focus 可见、移动端正常 |

### Phase 4 · AI 备赛助手（OpenAI 兼容通用接口，本地 / 云端）

| # | 任务 | 文件 | 验收 |
|---|------|------|------|
| 4.1 | 新增 AI 核心：配置预设与校验、赛程上下文、提示词、请求与响应/错误处理、本地规则降级 | `ai-assistant.js` | Node 可 `require`；`CodeCalAI` 全局可挂载；无 Key/本地回环/远程 Key 判定正确 |
| 4.2 | 新增 AI 面板 UI：头部入口、抽屉/弹层、设置、预设、快捷问题、多轮对话、清空、纯文本渲染、焦点与 Esc | `ai-assistant.js`、`ai-assistant.css` | 浏览器交互正常；无 `innerHTML` 注入模型内容 |
| 4.3 | 中英文列表页接入脚本、按钮与 `init({ getContests, getFavorites, lang })` | `zh-CN/index.html`、`en/index.html` | 打开面板、提问、关闭正常 |
| 4.4 | 新增 AI 逻辑测试并接入 CI | `tests/test_ai_assistant.js`、`.github/workflows/ci.yml` | 提示词/请求/错误/降级测试全部通过 |

### Phase 5 · 日历页 2.0

| # | 任务 | 文件 | 验收 |
|---|------|------|------|
| 5.1 | 引入核心与收藏；侧栏“只看收藏 (N)” | `zh-CN/calendar-modern.html`、`en/calendar-modern.html` | 开启后事件/即将开始/概览同步过滤 |
| 5.2 | 收藏事件 ★ 标记；弹窗收藏按钮并即时刷新 | 同上 + `calendar-modern.css` | 弹窗切换后事件标记与侧栏计数更新 |
| 5.3 | 导航增加“关于”；顶栏响应式微调 | 同上 + `calendar-modern.css` | 768–1200px 无重叠 |
| 5.4 | 深浅色与弹窗样式 | `calendar-modern.css` | 视觉正常，focus 可见 |

### Phase 6 · 关于页、文档与收尾

| # | 任务 | 文件 | 验收 |
|---|------|------|------|
| 6.1 | 介绍页升级为 2.0 内容并加入订阅与 AI 说明 | `zh-CN/intro.html`、`en/intro.html` | 描述与实际功能一致，无“15 分钟”旧文案 |
| 6.2 | 根入口页标注 2.0 | `index.html` | 显示 2.0 |
| 6.3 | 更新 README（功能、AI 配置、结构、测试命令） | `README.md` | 文档与代码一致 |
| 6.4 | 更新 CHANGELOG（2.0.0） | `CHANGELOG.md` | 条目清晰 |
| 6.5 | 验证与记录 | 全部 | 见下方验收清单 |

## 3. 文件影响清单

- 新增：`contest-core.js`、`ai-assistant.js`、`ai-assistant.css`、`tests/test_contest_core.js`、`tests/test_ai_assistant.js`、`docs/PRD-v2.0.md`、`docs/PLAN-v2.0.md`
- 修改：`zh-CN/{index,subscribe,calendar-modern,intro}.html`、`en/{index,subscribe,calendar-modern,intro}.html`、`index.html`、`index.css`、`calendar-modern.css`、`.github/workflows/ci.yml`、`README.md`、`CHANGELOG.md`
- 明确不改：`contests.json`、`feeds/**`、`contest_fetcher.py`、`generate_feeds.py`、`mailer/**`、`scheduler.py`、`zh-CN/calendar.html`、既有 Python 测试、`.gitignore`

## 4. 验证计划

### 自动化

```powershell
node tests/test_contest_core.js
node tests/test_ai_assistant.js
node tests/test_contest_favorites.js
python tests/test_contest_fetcher.py -v
python tests/test_mailer.py -v
python tests/test_generate_feeds.py -v
python -m py_compile contest_fetcher.py generate_feeds.py mailer/send_contest_email.py mailer/utils.py mailer/templates.py
git diff --check
```

### 本地浏览器验收

1. `python -m http.server 8080`，依次打开中英文列表页、订阅页、日历页、关于页。
2. 列表页：概览卡点击、平台 + 时间窗口 + 搜索 + 收藏 + 排序组合；空态清除筛选；导出当前筛选；Google 日历链接；刷新后收藏保留。
3. 订阅页：从收藏导入、清空已选、收藏 ★ 标记、7 天/30 天/自定义日期、导出 .ics。
4. 日历页：只看收藏、弹窗收藏/取消、事件 ★ 刷新、即将开始过滤。
5. AI 助手：无配置时本地筛选有明确标注；切换本地/云端预设与保存配置；输入问题发送（无可用模型时不报错、清晰提示）；Esc/遮罩关闭与焦点恢复；对话纯文本安全显示。
6. 中英文切换、浅色/深色主题、宽度 375 / 768 / 1280px、Console 无未捕获错误。

## 5. 风险与回滚

- 每完成一个阶段运行相关测试并在浏览器冒烟；若列表/订阅/日历出现无法定位的回归，可单独回退对应页面文件与新增样式，核心模块与其他页面互不依赖。
- 不提交 `contests.json` 等数据文件；所有改动应可在一个 2.0 提交中审阅。
- 所有新增测试通过前不勾选完成项。

## 6. 完成清单

- [x] Phase 1 共享核心与测试完成，CI 更新
- [x] Phase 2 列表页 2.0 完成
- [x] Phase 3 订阅页 2.0 完成
- [x] Phase 4 AI 备赛助手（本地 Ollama / OpenAI 通用接口）完成
- [x] Phase 5 日历页 2.0 完成
- [x] Phase 6 关于页与文档完成
- [x] 全部自动化测试通过
- [x] 浏览器双主题/响应式/交互冒烟通过（或记录未能自动验证的项目与原因）
- [x] `git diff --check` 无输出，未改动范围外文件
