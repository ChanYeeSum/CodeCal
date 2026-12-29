# CodeCal 2.0 - 编程竞赛决策工作台

[**简体中文**](README.md)

一个现代化的编程竞赛决策工作台，帮助竞赛爱好者追踪各大平台的比赛信息、用 AI 推荐比赛与规划备赛，并管理日历订阅。

> 更新：2.0 新增 AI 备赛助手（OpenAI 兼容接口，本地/云端可选）、决策工作台（统计卡、时间窗口、排序、倒计时）、收藏与订阅联动。
> 更新：第四轮改进新增收藏时间冲突检测与每周可参赛时间（列表页）、日历当前视图导出与赛前提醒（日历页）、AI 个性备赛画像（AI 助手）。
> 更新：高价值功能批次新增订阅多方案、本地时区显示切换、赛事难度标签与水平筛选、冲突二选一决策助手、邮件平台过滤与分组订阅。

## 特色功能

### AI 备赛助手
- 通过任意 OpenAI 兼容接口（`/chat/completions`）推荐比赛并生成备赛计划
- 内置 Ollama（`http://localhost:11434/v1`，无需 Key）、OpenAI、DeepSeek、OpenRouter 预设，也可自定义地址与模型
- API Key 仅保存在当前标签页的 `sessionStorage`，Base URL 与模型名保存在 `localStorage`
- 未配置接口或请求失败时，降级为明确标注的本地规则筛选，不伪装成 AI
- 可选本地备赛画像（水平 / 目标 / 偏好平台 / 每周可投入时间），仅在开启“在 AI 请求中使用”后随发送请求发出；画像仅作为偏好参考，不作为硬过滤，也不包含 API Key

### 决策工作台
- 概览统计卡：进行中 / 今日开赛 / 近 7 天 / 收藏，点击即可筛选
- 时间窗口（全部 / 今天 / 7 天内 / 30 天内 / 进行中）与排序（开始时间 / 名称 / 平台 / 时长）
- 实时状态、倒计时、统一时长格式
- 单场比赛加入 Google 日历，按当前筛选结果导出 `.ics`

### 收藏与订阅联动
- 列表页、日历页、订阅页共享收藏数据（`localStorage`）
- 日历页支持事件星标、只看收藏、详情弹窗直接收藏
- 订阅页支持从收藏导入、清空已选、搜索名称/平台、按 7 天内/30 天内筛选并导出 `.ics`

### 收藏时间冲突与可参赛时间
- 列表页自动检测收藏比赛之间的时间重叠（半开区间，端点相接不算冲突），卡片显示 ⚠ 冲突标签与详情
- 工具栏“只看时间冲突 (N)”筛选可与平台 / 搜索 / 收藏 / 时间窗口 / 排序叠加
- 可折叠“每周可参赛时间”面板：配置每周七天同日时段，保存后卡片标注“✓ 符合可用时间 / ✗ 不在可用时间”；配置仅存本机

### 日历当前视图导出与提醒
- 日历页可按当前月 / 周 / 日视图范围叠加平台与收藏筛选，导出 `.ics`（文件名含视图起止日期）
- 可选赛前提醒：不提醒 / 开赛时 / 提前 10 分钟 / 1 小时 / 1 天（写入 ICS `VALARM`）
- 无有效比赛时禁用导出按钮；固定平台订阅源与列表 / 订阅页导出行为不变

### 日历洞察（赛程密度与今日聚焦）
- 日历页统计当前视图范围内的赛程密度（按天计数）与今日聚焦摘要
- 复用 `contest-core.js` 时间解析与窗口计算，纯本地计算

### PWA 离线与更新
- 支持安装到主屏幕（`manifest.webmanifest`，含新扁平图标与中英文名称）
- Service Worker 缓存 App Shell：静态资源 cache-first，HTML / 赛程 JSON network-first，离线时降级到缓存
- AI 请求、授权请求与敏感配置不进入缓存；CDN（Vue / FullCalendar / 字体）同样缓存
- 离线 / 发现新版本时底部横幅提示，可一键刷新或关闭；中英文文案

### 功能工作台
- 新页面“工作台”（中英文）：今日聚焦（进行中置顶 + 倒计时 + 冲突摘要）
- 账户分析（仅本地）：收藏平台分布、参赛节奏（按星期）、可用时间匹配、冲突负载；可导入参赛历史 JSON 分析参赛频率 / 平均时长 / 最常开赛时段，数据仅存本机
- 快捷操作：导出本周 `.ics`（可选赛前提醒）、让 AI 助手预填本周规划问题
- 分析逻辑在 `workbench-core.js`（UMD，可 Node 测试）

### 订阅多方案与导入导出
- 订阅页可为不同场景保存多套已选比赛方案，一键切换、覆盖、重命名、删除
- 方案 JSON 导出 / 导入（支持合并与替换），存储键 `codecal_subscribe_plans_v1` 仅存本机，与收藏隔离
- 切换方案时仅把当前赛程中仍存在的 URL 用于导出，方案内原始 URL 不丢失

### 本地时区显示切换
- 列表 / 订阅 / 工作台页头部提供「北京时间 / 本地时间」切换按钮
- 底层数据、日期归属与 `.ics` 导出仍按北京时间，仅文本展示按所选时区转换（带时区标签）
- 存储键 `codecal_timezone_v1`，日历网格与密度/导出/分享继续保持北京时间自然日语义

### 赛事难度标签与水平筛选
- 根据比赛名称与链接推断难度（入门 / 进阶 / 高阶），卡片显示标签（仅供参考）
- 列表页可与平台、搜索、收藏等筛选叠加；AI 备赛画像水平可一键给出建议难度筛选

### 冲突二选一决策助手
- 收藏比赛冲突卡片可展开「对比取舍」，并排展示两场比赛得分与重叠时长
- 基于本机可参赛时间、参赛记录、时长与偏好平台的本地规则给出参考建议，明确标注非 AI 预测

### 邮件平台过滤与分组订阅
- 支持 `filters.platforms` 白名单与 `subscriptions` 收件组（每组独立平台、24/168 小时窗口、主题、是否附 ICS）
- 周报按平台分节展示；旧 `to`/`subject` 配置完全兼容
- 可选 GitHub Secrets：`DIGEST_PLATFORMS`（逗号分隔平台）与 `MAIL_GROUPS_JSON`（分组 JSON）

### 现代化界面
- 新粗野主义设计风格
- 支持明暗主题切换
- 响应式布局适配各种设备
- 流畅的动画和交互效果

### 多视图展示
- **列表视图**：概览统计、时间窗口、平台与搜索筛选、实时状态
- **工作台**：今日聚焦、账户分析（仅本地）、快捷导出与 AI 规划入口
- **日历视图**：直观的时间安排，支持周/日/月视图切换与收藏过滤
- **订阅视图**：多平台 `.ics` 订阅源、自定义导出
- **关于页**：2.0 功能与使用说明

### 邮件提醒
- 24小时比赛预告
- 精美的 HTML 邮件模板
- 支持多收件人配置
- GitHub Actions 自动化发送

## 支持平台

| 平台 | 说明 | 官网 |
|------|------|------|
| Codeforces | 全球最大的竞赛平台 | [codeforces.com](https://codeforces.com) |
| AtCoder | 日本顶级竞赛平台 | [atcoder.jp](https://atcoder.jp) |
| LeetCode | 算法题库和竞赛平台 | [leetcode.com](https://leetcode.com) |
| 牛客 | 综合竞赛和面试平台 | [nowcoder.com](https://www.nowcoder.com) |
| 洛谷 | 知名算法竞赛平台 | [luogu.com.cn](https://www.luogu.com.cn) |

## 快速开始

### 在线访问

访问官网：[https://ChanYeeSum.github.io/CodeCal/](https://ChanYeeSum.github.io/CodeCal/)

### 本地部署

1. 克隆仓库：
   ```bash
   git clone https://github.com/ChanYeeSum/CodeCal.git
   cd CodeCal
   ```

2. 安装 Python 依赖：
   ```bash
   python -m pip install -r requirements.txt
   ```

3. 单命令启动（网页服务 + 后台定时拉取）：
   ```bash
   python scheduler.py
   ```

4. 访问网页：
   - 中文版：`http://localhost:8080/zh-CN/`
   - 英文版：`http://localhost:8080/en/`
   - 根路径 `http://localhost:8080` 按浏览器语言自动跳转

5. 数据更新（`scheduler.py` 仅用于本地）：
   - 启动时立即抓取一次，之后每 60 分钟自动更新 `contests.json`，`Ctrl+C` 停止
   - 线上 GitHub Pages 由 GitHub Actions 每小时自动刷新，不依赖此脚本
   - 手动单次抓取：`python contest_fetcher.py`
   - 可选：本地运行单元测试：
     ```bash
     python tests/test_contest_fetcher.py -v
     python tests/test_mailer.py -v
     python tests/test_generate_feeds.py -v
     node tests/test_contest_core.js
     node tests/test_ai_assistant.js
     node tests/test_contest_favorites.js
     node tests/test_contest_planner.js
     node tests/test_pwa.js
     node tests/test_calendar_insights.js
     node tests/test_workbench_core.js
     node tests/test_subscribe_plans.js
     node tests/test_timezone.js
     node tests/test_contest_level.js
     node tests/test_conflict_advisor.js
     node tests/test_calendar_share.js
     node tests/test_backup.js
     ```

### AI 助手配置

点击列表页头部“✨ AI 助手”打开面板，再点击设置按钮：

- **本地 Ollama**：先运行 `ollama serve` 并拉取模型（如 `ollama pull qwen2.5:7b`），Base URL 保持 `http://localhost:11434/v1`，API Key 留空
- **云端兼容服务**：选择 OpenAI / DeepSeek / OpenRouter 预设或自定义，填写 Base URL、模型名与 API Key
- 配置保存在浏览器本地（Key 仅在 `sessionStorage`），不会提交到仓库；未配置时使用本地规则筛选并明确提示

### 配置邮件提醒

1. 准备配置文件：
   ```bash
   cp mailer/config.example.json mailer/config.json
   ```

2. 编辑 `config.json`，填入 SMTP 服务器信息

3. 配置 GitHub Actions Secrets：
   - `SMTP_HOST`：SMTP 服务器地址（如 smtp.gmail.com）
   - `SMTP_PORT`：端口（如 587）
   - `SMTP_USERNAME`：用户名
   - `SMTP_PASSWORD`：密码或应用密码
   - `SMTP_FROM`：发件人邮箱
   - `TO_ADDRESSES`：收件人列表（逗号分隔）
   - `DIGEST_PLATFORMS`（可选）：平台白名单，逗号分隔，如 `Codeforces,AtCoder`
   - `MAIL_GROUPS_JSON`（可选）：分组订阅 JSON 数组，每项含 `to`、`platforms`、`hours`（24 或 168）、`subject`、`send_ics`

## 技术栈

### 前端
- **Vue 3**：响应式数据处理
- **FullCalendar**：日历视图实现
- **CSS Variables**：主题切换
- **Local Storage**：用户偏好存储

### 后端
- **Python**：数据爬取
- **SMTP**：邮件发送
- **GitHub Actions**：自动化部署

### 自动化流程
- 每小时自动更新比赛数据（GitHub Actions 定时任务）
- Pull Request / push 自动运行单元测试（GitHub Actions）
- 智能缓存机制确保离线可用
- 每日定时发送邮件提醒

## 项目结构

```
CodeCal/
├── index.html              # 语言跳转入口（标注 2.0，按浏览器语言跳转至 zh-CN / en）
├── zh-CN/                  # 中文页面
│   ├── index.html          # 列表视图 / 决策工作台
│   ├── workbench.html      # 功能工作台
│   ├── calendar-modern.html # 日历视图
│   ├── subscribe.html      # 订阅/导出页面
│   ├── intro.html          # 关于页面
│   └── calendar.html       # 旧版日历页（遗留）
├── en/                     # 英文页面（与 zh-CN 一一对应）
│   ├── index.html
│   ├── workbench.html
│   ├── calendar-modern.html
│   ├── subscribe.html
│   └── intro.html
├── index.css               # 列表样式
├── workbench-core.js       # 工作台分析核心（UMD，可测试）
├── calendar-modern.css     # 日历样式
├── platform-tag.css        # 平台标签样式
├── ai-assistant.css        # AI 助手抽屉样式
├── contests.json           # 比赛数据（根目录，供 Actions 更新）
├── requirements.txt        # Python 依赖清单
├── contest_fetcher.py      # 数据爬取脚本
├── contest-time.js         # 前端共享时间工具（北京时间统一）
├── contest-core.js         # 2.0 共享核心（状态/倒计时/筛选/ICS）
├── ai-assistant.js         # AI 备赛助手（OpenAI 兼容接口 + 本地降级）
├── contest-favorites.js    # 收藏存储工具
├── scheduler.py            # 本地一键启动：web 服务 + 每 60 分钟定时爬取
├── docs/                   # 2.0 PRD 与实施计划
├── README.md               # 中文文档
├── tests/                  # 单元测试（抓取 + 邮件 + 前端核心/AI/收藏）
├── mailer/                 # 邮件模块
│   ├── send_contest_email.py
│   ├── templates.py
│   └── utils.py
├── icons/                  # 平台图标
└── .github/workflows/      # GitHub Actions
    └── ci.yml              # 单元测试 CI
```

## 自定义开发

### 修改前端界面
编辑 `zh-CN/`（中文）与 `en/`（英文）下对应页面及根目录相关 CSS 文件

### 调整邮件模板
在 `mailer/templates.py` 中修改 HTML 模板

### 添加新平台
在 `contests.json` 中添加数据，更新平台标签样式

## 参与贡献

欢迎提交 Issue 和 Pull Request！

1. Fork 本仓库
2. 创建特性分支：`git checkout -b feature/AmazingFeature`
3. 提交改动：`git commit -m 'Add some AmazingFeature'`
4. 推送分支：`git push origin feature/AmazingFeature`
5. 提交 Pull Request

## 安全说明

- 所有密钥通过 GitHub Secrets 管理
- 邮件使用 SSL/TLS 加密传输
- 配置文件已加入 .gitignore

## 开源协议

本项目基于 MIT 协议开源，详见 [LICENSE](LICENSE) 文件。

## 版权信息

© [ChanYeeSum](https://github.com/ChanYeeSum). All rights reserved.

[GitHub 仓库](https://github.com/ChanYeeSum/CodeCal) | [作者主页](https://github.com/ChanYeeSum)