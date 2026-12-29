# 首页侧边栏改造 + 版本徽章/Logo 迁移 设计文档

日期：2026-12-29

## 意图

当前首页是单列纵向布局：筛选控件（搜索 / 平台 / 收藏开关 / 时间窗口 / 排序 /
可参赛时间）全部堆在赛事网格上方，用户浏览比赛时要穿越一长条控件带。

改造为左右双栏：筛选全部进左侧边栏，右侧主体只留赛事列表与状态信息。
同时把版本徽章从页头标题旁迁到侧边顶部，与 Logo 组成侧边锚点标识。

## 目标

- 左侧边栏固定（桌面 sticky），包含：Logo + 版本徽章、统计卡片、搜索、
  平台筛选、收藏 / 时间冲突 / 记录三个开关、时间窗口、排序、每周可参赛时间
- 右侧主体：日期范围状态条、加载 / 错误 / 空态、比赛网格、更新时间
- 页头保留：标题「编程竞赛日历」+ AI 助手 / 导出 .ics / EN / 主题菜单
- 移动端（≤900px）侧边栏折叠为控件块，叠在网格上方，保持单列习惯

## 非目标

- 不改比赛卡片内部结构（成绩录入 / 备注 / 冲突块不动）
- 不改导航页签（view-switcher 仍横贯页顶）
- 不做可收起/展开的抽屉式边栏（sticky 固定即可，复杂度收益比不划算）

## 约束

- 纯 CSS 布局改造 + HTML 块移动，Vue 绑定与方法零改动
- 双语 zh-CN / en 结构对称
- 沿用现有 CSS 变量与响应式断点习惯（768px 已在用，新增 900px 断点）
- Logo 用现有 `icons/brand/logo.svg`（512×512，狂奔可缩放），尺寸 ~44px

## 布局规格

桌面（>900px）：

```
.container { display: grid; grid-template-columns: 264px 1fr; gap: 20px; }

.sidebar {
    position: sticky; top: 16px; align-self: start;
    max-height: calc(100vh - 32px); overflow-y: auto;
    display: flex; flex-direction: column; gap: 16px;
}

.sidebar-brand {   /* logo + 版本徽章 */
    display: flex; align-items: center; gap: 10px;
    padding: 12px; border 2px solid var(--border-color); border-radius: 10px;
}
.sidebar-brand img { width: 44px; height: 44px; }
.sidebar-brand .version-badge { margin-left: 0; }  /* 徽章不再 margin-left:8px */
```

移动端（≤900px）：`.container` 恢复单列；`.sidebar` 的 sticky / grid 两列取消，
li各控件块保持原样横排（平台按钮行、开关行允许 wrap）。

## 工作步骤

1. zh-CN/index.html：把 stats-overview / filters / favorites-toolbar /
   decision-toolbar / availability-panel 移入 `<aside class="sidebar">`，
   页头移除 version-badge，sidebar-brand 放 logo + 徽章
2. en/index.html：同上结构对称
3. index.css：container 加 grid 双列，.sidebar sticky，各控件块间距整理，
   新增 ≤900px 断点回退单列
4. dashboard.html 同步加 sidebar-brand？——否，dashboard 保持现状（它是独立页，
   已有 header + back link，不强制对齐）
5. 浏览器验证：桌面双栏、移动端单列、筛选行为不变（统计卡片点击仍切换 range）

## 待实现者决定

- sidebar 宽度 264px 与 sticky top 16px 为建议值，按视觉微调
- 平台筛选按钮行在侧边栏内仍保留横向 wrap 排（窄列下 wrap 为两行），
  不改成纵向堆叠——保持现有 filter-btn 样式最省改动
