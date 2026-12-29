# ICS 订阅源

本目录下的 `.ics` 文件由仓库根目录的 `generate_feeds.py` 根据 `contests.json` 自动生成，请不要手动编辑。

固定订阅地址（部署到 GitHub Pages 后）：

- 全部平台：https://chanyeesum.github.io/CodeCal/feeds/all.ics
- Codeforces：https://chanyeesum.github.io/CodeCal/feeds/codeforces.ics
- LeetCode：https://chanyeesum.github.io/CodeCal/feeds/leetcode.ics
- NowCoder：https://chanyeesum.github.io/CodeCal/feeds/nowcoder.ics
- 洛谷：https://chanyeesum.github.io/CodeCal/feeds/luogu.ics
- AtCoder：https://chanyeesum.github.io/CodeCal/feeds/atcoder.ics

本地重新生成：

```bash
python generate_feeds.py
```

## 数据质量与状态产物

除 `.ics` 外，管线还会生成以下三个文件（同样由脚本生成，请勿手工编辑）：

- `health.json`：由 `contest_fetcher.py` 每次抓取时写入，记录每个平台的健康快照——`platform`、`status`（`ok | empty | failed | cached`）、`contest_count`、`checked_at`；失败时仅记录简短错误类别（如 `timeout` / `http_error` / `parse_error`），不含凭据或异常细节。
- `status.json`：由 `generate_feeds.py` 在生成 ICS 的同时合并写出，包含 `generated_at`、`timezone`、`overall`（`ok | degraded | unknown`，无健康输入时为 `unknown` 不伪造成功）、`quality`（坏时间格式 / 缺必填字段 / 重复 URL / 已过期仍保留的条数）、`feeds`（每个订阅源的事件数）与 `platforms`（来自 `health.json`）。
- `status.html`：与 `status.json` 同源的中文运维快照页（纯静态、不挂站点导航），可直接打开浏览整体状态、平台健康与数据质量。

更新方式：`update_contests.yml` 每小时抓取后自动生成并提交；本地按上面的命令重新生成即可。历史 ICS 订阅链接不受影响。
