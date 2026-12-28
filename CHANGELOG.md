# 更新日志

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
