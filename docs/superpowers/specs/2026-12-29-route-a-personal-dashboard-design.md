# CodeCal 路线 A：个人备赛仪表盘 设计文档

日期：2026-12-29

## 意图与动机

CodeCal 当前解决的是「下一场比赛是什么」，但参赛之后用户无迹可查。路线 A 把
CodeCal 从信息展示工具升级为个人成长闭环：参加 → 记录 → 分析 → 改进。

核心问题：我在比赛之后到底成长了多少？哪些题型和平台拖了后腿？

## 目标

- 赛后即时、灵活地录入成绩（AC 数 / 排名 / 耗时、与 journal 备注联动）
- 一段时间内趋势图表可感知（AC 率、平台分布、时间节奏）
- 弱项推理：将连续参赛记录映射到「薄弱环节提示」
- 长期目标可视化：进度条 + 里程碑提醒
- AI 助手读取个人数据，提供针对性备赛任务而非泛泛推荐

## 非目标

- 不接入 Codeforces API 自动拉取 rating（不依赖外部接口）
- 不支持题目级别的标签体系（区间题材略）
- 不做单测以外的大规模自动化测试体系（沿用现有 Node 测试模式）
- 不引入后端服务

## 约束

- 所有用户数据只存在浏览器 localStorage，不能上传
- 沿用现有 Vue 3 CDN + UMD JS 模式，无构建步骤
- 双语（zh-CN / en）结构必须完整覆盖
- 不破坏现有 contest journal / favorites / planner 的 localStorage schema
- 改动量尽量最小，不重构现有模块

## 实现方式

三种方式推敲后选定 **方式一：新页面 + 渐进增强**，理由：

- 成绩录入入口复用现有比赛卡片 UI（journal 旁），用户行为自然
- 仪表盘独立页面，不污染 workbench 已有布局，可单独迭代
- 模块边界清晰，便于 Node 测试
- 不改动现有 journal 文件，避免数据迁移风险

方式二（嵌入式进 workbench）会让 workbench 越来越重；方式三（独立微前端）
缺少成绩录入的自然入口。

## 模块划分

### 新增 UMD 模块

**`assets/js/metrics-core.js`**（`CodeCalMetrics`）

职责：成绩数据存储 + 统计聚合。

```
STORAGE_KEY = 'codecal_metrics_v1'
schema:
  entries: { }
    [url]: { ts, acCount?, rank?, timeSpentMinutes?, platform?, contestName?, note? }
```

API 暴露：

- `createMetricsStore(storage)` — 工厂函数沿用 journal 模式
- `normalizeMetric(raw)` — 规范化单条成绩
- `normalizeState(raw)` — 规范化完整状态
- `getMetrics(entries)` — 统计聚合：total、platformDist、avgAc、recent7d、trend
- `detectWeakPlatforms(entries)` — 从平台分布 + AC 率推断弱项
- `computeMetricsBar(entries, options)` — 按窗口（7d / 30d / 90d / all）切片

### 新增 UMD 模块

**`assets/js/goals-core.js`**（`CodeCalGoals`）

职责：长期目标追踪（创建 / 更新 / 进度计算）。

```
STORAGE_KEY = 'codecal_goals_v1'
schema:
  goals: [ ]
    { id, title, target(数值类型), current, platform?, createdAt, updatedAt, unit? }
```

API 暴露：

- `createGoalsStore(storage)`
- `addGoal(goal)` / `updateGoal(id, patch)` / `removeGoal(id)`
- `computeProgress(goal)` — 进度百分比 + 是否已达成
- `summarizeGoals()` — 概览：总数、进行中、已完成、本周新增

### 修改 `assets/js/contest-journal.js`

journal entry 增加可选字段（不侵入现有 status/note 逻辑）：

```
{ status, note, updatedAt, metric?: { acCount?, rank?, timeSpentMinutes? } }
```

仅在用户主动录入成绩时才写入 metric 字段；旧数据自动兼容。

### 修改 `zh-CN/index.html` / `en/index.html`

1. 比赛卡片 journal 按钮旁增加 📊 成绩录入按钮
2. 点击后展开 inline 表单（与现有 journal edit 内联模式一致）
3. 表单项：AC 数（数字）、排名（数字）、耗时分钟（数字）
4. 保存后调用 CodeCalMetrics.set(url, metric)，写入 journalStore
5. 顶部导航增加「我的仪表盘」入口 → dashboard.html

### 新增页面

**`zh-CN/dashboard.html` / `en/dashboard.html`**

页面结构：

1. 顶部统计卡片：参赛总数、平均 AC、近 7 天参赛次数、活跃平台数
2. 平台分布图（简单柱状，不依赖图表库）
3. 参赛趋势折线（近 30 天 AC 数 / 参赛数，用 SVG 手绘）
4. 弱项提示卡片：列出推断的薄弱平台 + 建议动作
5. 长期目标卡片：进度条列表，支持添加/编辑/删除
6. 近期参赛记录表格（最近 20 条，含成绩字段）

页面底部的 AI 助手入口传递个人 metrics 上下文。

### AI 助手集成

`ai-assistant.js` 修改点：

- `buildSystemContent(options)` 增加 `options.metrics` 参数
- 系统提示追加「用户近期参赛数据（本地存储，仅作为偏好参考）」节
- `buildMessages(options)` 保持原有结构，新增 metrics block

不改 AI 请求协议，只在 system prompt 里多一段上下文。

## 工作步骤

1. 创建 `metrics-core.js` + 测试（纯逻辑，Node 可测）
2. 创建 `goals-core.js` + 测试
3. 扩展 journal 模块以携带 metric 字段（向后兼容）
4. 扩展 `zh-CN/index.html` / `en/index.html`（成绩录入 UI + 导航入口）
5. 创建 `dashboard.html` 双语页面 + CSS
6. 扩展 `ai-assistant.js`（system prompt 注入）
7. CI / 测试验证

## 待实现者决定

- dashboard 图表用纯 SVG 还是引入轻量 chart 库（若后者则需打包，倾向 SVG）
- goals 单位枚举（小时 / 题数 / 场次 / rating）是否做成可扩展字典
- 成绩录入表单的字段是否支持平台默认值预填（如 Codeforces 默认带 contestId）
- 弱项检测规则阈值是否暴露在设置面板（默认写死在 core 模块）
