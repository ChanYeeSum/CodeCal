# CodeCal 品牌资产

本目录存放 CodeCal 的 Logo 与品牌图形资产。

## 文件说明

| 文件 | 用途 | 格式 |
|------|------|------|
| `logo.svg` | **主 Logo** / favicon，由 `index.html` 引用，适用于浏览器标签页、页头 | SVG |
| `competition-calendar-icon.svg` | 纯图标版本（无文字），适用于 App 图标、PWA、社交头像 | SVG |
| `competition-calendar-logo.svg` | 横版带文字（图形 + 中英文名称），适用于页头 Wordmark | SVG |
| `competition-calendar-logo-stacked.svg` | 竖版带文字（图形上方，中英文居中下方），适用于移动端、印刷品 | SVG |

## 颜色规范

- 主色：`#4f46e5`（靛青）
- 边框：`#0f172a`（深墨）
- 卡片渐变：`#3348D8` → `#131C6B`
- 日期栏渐变：`#FFD166` → `#FF9A1F`
- 金色奖杯：`#FFF0B8` → `#FFC845` → `#F08A00`

## 使用建议

- 网站 favicon：直接引用 `logo.svg`，矢量格式支持任意缩放
- 暗色模式下，可通过 CSS 覆盖 SVG `fill`/`stroke` 进行适配
- 如需位图，可将 `logo.svg` 在 512×512 下导出为 PNG 替换 `icons/pwa-192.png` / `pwa-512.png`
