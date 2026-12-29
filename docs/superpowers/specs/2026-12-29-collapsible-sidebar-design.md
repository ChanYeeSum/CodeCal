# 可收起侧边栏 + 紧凑化 设计文档

日期：2026-12-29

## 问题

当前侧边栏：
- 内容总高 889px vs 视口可用 ~595px → 内部滚动条 + 顶部控件（统计）看不到要滚
- 平台筛选按钮横向铺 6 列挤死在 264px 列内（filters 占 390px 高）
- 「有点丑」主因：brand + 四组控件块直接堆叠，没有视觉分组、没有收放空间

## 意图

侧边栏可收起——桌面默认展开，收起后窄条只留品牌 icon（52px），主体全宽。
用户点汉堡按钮收起/展开，转场平滑。

## 目标

- 屏幕中央汉堡按钮（侧边栏右端外凸），点击切换展开/收起
- 收起态：sidebar 宽 52px，只显示品牌 logo（居中），隐藏所有控件
- 展开态：264px 完整侧边栏（基准不变）
- 转场 transition width 0.25s ease + 内容 opacity 淡出淡入
- 平台筛选按钮改纵向堆叠（窄列里 6 个按钮横排是丑根源）

## 非目标

- 不做移动端收起（≤900px 本就单列侧边在上方，无收起态）
- 不做拖拽调节宽度（固定 52/264 两态）

## 约束

- Vue data 加 `sidebarOpen: true`，hamburger `@click="sidebarOpen = !sidebarOpen"` + class 绑定
- CSS `.sidebar.collapsed` 收窄 + overflow hidden 裁切内容；icon 留着不裁
- 移动端 CSS（≤900px）保持原行为：sidebar 铺满、hamburger 隐藏、无 collapse
- 双语：hamburger 用 aria-label，无文案 key

## 布局规格

```css
.sidebar-toggle {
    position: fixed; left: 264px; top: 80px; z-index: 50;
    width: 28px; height: 28px; border-radius: 50%;
    /* 展开时贴着 sidebar 右缘，收起时 -- 随之移动靠 JS/transition */
}
.sidebar.collapsed { width: 52px; overflow: hidden; }
.sidebar.collapsed .sidebar-content { opacity: 0; pointer-events: none; }
.sidebar.collapsed .sidebar-brand { justify-content: center; }
.sidebar.collapsed .sidebar-brand img { width: 36px; height: 36px; }
.sidebar.collapsed .version-badge { display: none; }
.sidebar { transition: width 0.25s ease; }
.sidebar-content { transition: opacity 0.2s ease; }
```

汉堡按钮位置随 sidebar 宽移动：CSS calc 不够稳，用 JS 同步 left（264→52）。

## 工作步骤

1. zh-CN/index.html 加 `sidebarOpen` data + hamburger + `.sidebar-content` 包裹控件 + class 绑定
2. en/index.html 同步
3. index.css 追加 collapse 样式 + filters 改纵向
4. JS toggle 同步 hamburger left
5. 浏览器验证：展开/收起、平滑转场、移动端不变、平台按钮纵向堆叠

## 待实现者决定

- hamburger 放 sidebar 内部右端 vs 固定在 sidebar 右缘之外（建议后者，避免被裁切）
- 收起态 width 52px（仅 logo 居中）vs 56px（logo 44 + padding）
