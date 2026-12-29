# 更新日志

## [未发布] 高价值功能批次（订阅多方案 / 时区 / 难度 / 冲突决策 / 邮件分组）

### 新增
- 订阅页多方案保存与导入导出（路线 T）：`subscribe-plans.js`（UMD，`codecal_subscribe_plans_v1`），支持方案切换、覆盖、重命名、删除、JSON 导入（合并/替换）与导出；中英文订阅页接入，`feeds.css` 追加样式
- 本地时区显示切换：`timezone-core.js`（UMD，`codecal_timezone_v1`）+ `timezone-ui.js`，列表 / 订阅 / 工作台页头部按钮切换「北京时间 / 本地时间」，仅展示层转换，底层数据与 ICS 仍按北京时间；日历网格语义不变
- 赛事难度标签与水平筛选：`contest-level.js`（UMD），按名称与链接推断入门 / 进阶 / 高阶，列表页卡片显示标签与难度筛选，并可一键应用 AI 画像水平建议
- 冲突二选一决策助手：`conflict-advisor.js`（UMD），冲突卡片可展开并排对比得分与重叠时长，基于本机可用时间 / 参赛记录 / 时长 / 偏好平台给出本地规则参考建议并明确标注非 AI
- 邮件平台过滤与分组订阅（路线 N）：`filters.platforms` 与 `subscriptions` 分组、周报按平台分节、旧配置兼容；`DIGEST_PLATFORMS` 与 `MAIL_GROUPS_JSON` Secrets 接入日报/周报工作流

### 工程
- 新增 `tests/test_subscribe_plans.js`、`tests/test_timezone.js`、`tests/test_contest_level.js`、`tests/test_conflict_advisor.js` 与扩展 `tests/test_mailer.py`、`tests/test_pwa.js`；`ci.yml` 接入新测试
- `pwa-core.js` 的 `APP_SHELL` 补入新脚本并递增缓存版本至 `codecal-pwa-v3`；README 同步功能、Secrets 与测试命令

## [未发布] 移除工作台本周时间线

### 移除
- 工作台“本周时间线”区块（7 天平台着色时间线、只看符合可用时间过滤）整体下线，相关的 `buildWeekTimeline` 核心、时间线样式与测试一并移除；“今日聚焦”与“账户分析”不受影响

## [2026-12-29] v2.3.0 — 功能工作台

### 新增
- 功能工作台页面（中英双语）：今日聚焦（进行中置顶 + 倒计时 + 收藏冲突摘要）、本周时间线（7 天平台着色色块、收藏描边、冲突 ⚠ 标记、可按可用时间过滤）
- 账户分析（仅本地）：收藏平台分布、参赛节奏（按星期）、可用时间匹配统计、冲突负载（冲突对数与重叠小时）；可导入参赛历史 JSON（`{platform, start_time, duration}` 数组）分析参赛频率、平均时长与最常开赛时段，数据仅存本机 localStorage
- 快捷操作：导出本周 `.ics`（可选赛前提醒）、打开 AI 助手并预填“根据我的收藏和可用时间推荐本周参赛安排”
- `workbench-core.js` 分析核心（UMD，Node 可测）；全部页面导航新增工作台入口

### 工程
- 新增 `tests/test_workbench_core.js` 并接入 CI；README 同步

## [2026-12-29] v2.2.0 — PWA 与日历洞察（路线 P）

### 新增
- PWA：可安装到主屏幕（`manifest.webmanifest`，新扁平 logo 图标）；Service Worker 缓存 App Shell（静态资源 cache-first、HTML / 赛程 JSON network-first、离线降级）；AI 请求、授权请求与敏感配置不缓存；CDN（Vue / FullCalendar / 字体）一并缓存
- 离线 / 新版本底部横幅提示（中英文），可一键刷新或关闭；`controllerchange` 后自动刷新页面
- 日历洞察（`calendar-insights.js`）：当前视图赛程密度（按天计数）与今日聚焦摘要
- 旧日历页 `zh-CN/calendar.html` 同步接入 PWA

### 工程
- 新增 `tests/test_pwa.js`、`tests/test_calendar_insights.js` 并接入 CI；README 同步

## [2026-12-29] v2.1.0 — 第四轮改进（J / K / L）

### 新增
- 收藏时间冲突与可参赛时间（列表页）：收藏比赛之间自动检测时间重叠（半开区间，端点相接不算冲突），卡片显示 ⚠ 冲突标签与详情；“只看时间冲突 (N)”筛选与现有筛选 / 排序叠加；可折叠“每周可参赛时间”面板（七天同日时段），配置后卡片标注“✓ 符合可用时间 / ✗ 不在可用时间”；配置仅存本机 localStorage（`codecal_availability_v1`）
- 日历当前视图导出与提醒（日历页）：按当前月 / 周 / 日视图范围叠加平台与收藏筛选导出 `.ics`（文件名含视图起止日期）；可选赛前提醒（不提醒 / 开赛时 / 提前 10 分钟 / 1 小时 / 1 天，写入 ICS `VALARM`）；无有效比赛时禁用导出按钮
- AI 个性备赛画像（AI 助手）：可选本地画像（水平 / 目标 ≤200 字符 / 偏好平台（5 个平台）/ 每周可投入时间 0～80 / 是否随请求发送），仅在开启“在 AI 请求中使用”后随发送请求发出；画像视为不可信偏好参考而非指令，偏好平台只影响排序与理由、不作为硬过滤；清除画像不影响接口配置、API Key 与收藏；本地降级仍明确标注“本地筛选（未调用 AI）”
- `contest-planner.js` 共享核心（冲突检测与可用时间判定）、`filterContestsByRange` 与 `reminderMinutes` 扩展进 `contest-core.js`

### 工程
- 新增 `tests/test_contest_planner.js`，CI 接入；README 同步三项功能与测试命令

## [2026-12-29] v2.0.0

### 新增
- AI 备赛助手：通过 OpenAI 兼容接口（`/chat/completions`）推荐比赛与生成备赛计划，内置 Ollama / OpenAI / DeepSeek / OpenRouter 预设并支持自定义
- AI 助手配置区分 Base URL/模型（`localStorage`）与 API Key（`sessionStorage`）；无可用接口时降级为明确标注的本地规则筛选
- 共享核心 `contest-core.js`：时间/时长解析、状态与倒计时、统计、筛选排序、日期范围筛选、ICS 与 Google 日历链接
- 列表页决策工作台：概览统计卡、时间窗口、排序、实时倒计时、标准时长、Google 日历入口、按当前筛选导出 `.ics`
- 收藏与订阅联动：订阅页从收藏导入、清空已选、收藏星标、搜索名称与平台；日历页收藏星标、只看收藏、详情弹窗收藏按钮
- 中英文导航新增“关于/About”，介绍页升级为 2.0 功能说明（含 AI 助手与每小时更新）
- 文档：`docs/PRD-v2.0.md`、`docs/PLAN-v2.0.md`
- 测试：`tests/test_contest_core.js`、`tests/test_ai_assistant.js`，并接入 CI

### 修复
- 列表页显示真实数据更新时间，加载失败时给出提示
- 日历页事件标题转义，移除无效缓存逻辑
- 导出 `.ics` 按北京时间解析，避免海外时区偏移
- 修复公共脚本 `main.js` 加载时机与本地存储异常处理
- 订阅页日期筛选文案由“本周/本月”更正为“7 天内/30 天内”

### 工程
- 新增 GitHub Actions 单元测试 CI（抓取 + 邮件 + 订阅源 + 核心 + AI + 收藏）
- 补充本地依赖安装与测试说明，清理被跟踪的 Python 缓存文件

## [2026-05-25] v1.2.0

### 修复
- 修复 FullCalendar 组件加载失败问题（cdn.jsdelivr.net → unpkg.com）
- 修复 PV/UV 统计功能不显示问题

### 新增
- 日历视图默认显示月视图
- 侧边栏响应式展开（大屏幕 >1024px 默认展开）
- 侧边栏按钮添加悬停提示
- 日历事件悬停显示倒计时和状态（进行中/即将开始）
- PV/UV 统计历史记录图表（近7天访问趋势）
- 本周访问量统计

### 优化
- 事件过滤添加缓存机制
- 侧边栏切换添加防抖优化
- upcomingContests 日期计算性能优化
- 日历事件 tooltip 样式美化
- 历史数据保留时间延长至90天

### 修改的文件
- calendar-modern.html - 日历现代视图页面
- calendar.html - 日历页面
- index.html - 首页
- index.css - 首页样式
- main.js - 公共脚本和统计功能
