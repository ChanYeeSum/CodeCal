#!/usr/bin/env python3
"""Generate subscribable .ics feeds from contests.json."""
import argparse
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from mailer.utils import SHANGHAI_TZ, load_contests, parse_duration

ROOT = Path(__file__).resolve().parent
DEFAULT_CONTESTS = ROOT / "contests.json"
DEFAULT_OUTPUT_DIR = ROOT / "feeds"

REQUIRED_CONTEST_FIELDS = ("platform", "name", "start_time", "duration", "url")
STATUS_TIMEZONE = "Asia/Shanghai"

FEEDS = [
    ("all", "all.ics", "CodeCal 全部比赛"),
    ("Codeforces", "codeforces.ics", "CodeCal Codeforces 比赛"),
    ("LeetCode", "leetcode.ics", "CodeCal LeetCode 比赛"),
    ("NowCoder", "nowcoder.ics", "CodeCal NowCoder 比赛"),
    ("luogu", "luogu.ics", "CodeCal 洛谷比赛"),
    ("AtCoder", "atcoder.ics", "CodeCal AtCoder 比赛"),
]


def _escape_ics_text(value):
    return (
        str(value)
        .replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
        .replace("\r", "\\n")
    )


def _to_utc_ics(dt):
    if dt.tzinfo is None:
        dt = SHANGHAI_TZ.localize(dt)
    return dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _parse_utc_start(raw_start):
    """解析 contests.json 中的 UTC ISO 8601 字符串，返回带时区的 datetime。"""
    try:
        # 格式: 2027-01-24T20:00:00Z
        dt = datetime.strptime(raw_start, "%Y-%m-%dT%H:%M:%SZ")
        return dt.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


def filter_future_contests(contests, now=None):
    """Return future contests with start_dt/end_dt, sorted by start time."""
    now = now or datetime.now(timezone.utc)
    result = []
    for contest in contests or []:
        if not isinstance(contest, dict):
            continue
        try:
            raw_start = str(contest.get("start_time", "")).strip()
            start = _parse_utc_start(raw_start)
            if start is None:
                continue
        except (TypeError, ValueError):
            continue
        if start < now:
            continue
        end = start + parse_duration(contest.get("duration", ""))
        result.append({**contest, "start_dt": start, "end_dt": end})
    result.sort(key=lambda item: item["start_dt"])
    return result


def build_calendar(contests, calendar_name):
    """Build a complete VCALENDAR string for already-filtered contests."""
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//CodeCal//Contest Feeds//ZH-CN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{calendar_name}",
        "X-WR-TIMEZONE:Asia/Shanghai",
        "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
        "X-PUBLISHED-TTL:PT1H",
    ]
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    for contest in contests:
        url = contest.get("url", "")
        uid = re.sub(r"[^a-zA-Z0-9]", "_", url) + "@codecal"
        description = f'平台：{contest.get("platform", "")}\n比赛链接：{url}'
        lines.extend([
            "BEGIN:VEVENT",
            f"UID:{uid}",
            f"DTSTAMP:{stamp}",
            f"DTSTART:{_to_utc_ics(contest['start_dt'])}",
            f"DTEND:{_to_utc_ics(contest['end_dt'])}",
            f"SUMMARY:{_escape_ics_text(contest.get('name', ''))}",
            f"DESCRIPTION:{_escape_ics_text(description)}",
            f"URL:{url}",
            "END:VEVENT",
        ])
    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def check_quality(contests, now=None):
    """Count data-quality issues in the raw contests list."""
    now = now or datetime.now(SHANGHAI_TZ)
    bad_time = 0
    missing = 0
    duplicates = 0
    expired = 0
    seen = set()
    for contest in contests or []:
        if not isinstance(contest, dict):
            missing += 1
            continue
        if any(
            not isinstance(contest.get(field), str) or not contest.get(field).strip()
            for field in REQUIRED_CONTEST_FIELDS
        ):
            missing += 1
            continue
        try:
            start = _parse_utc_start(str(contest["start_time"]).strip())
            if start is None:
                bad_time += 1
                continue
        except (TypeError, ValueError):
            bad_time += 1
            continue
        key = (str(contest["platform"]).strip(), str(contest["url"]).strip())
        if key in seen:
            duplicates += 1
            continue
        seen.add(key)
        if start < now:
            expired += 1
    return {
        "total": len(contests or []),
        "bad_time_format": bad_time,
        "missing_fields": missing,
        "duplicate_urls": duplicates,
        "expired_retained": expired,
    }


def overall_status(platforms):
    """Aggregate platform health into an overall status without faking success."""
    if not platforms:
        return "unknown"
    if any(item.get("status") == "failed" for item in platforms):
        return "degraded"
    return "ok"


def build_status(contests, health=None, now=None):
    """Merge contests quality, feed stats and platform health into status.json data."""
    now = now or datetime.now(SHANGHAI_TZ)
    upcoming = filter_future_contests(contests, now=now)
    feeds = {}
    for key, _filename, _name in FEEDS:
        selected = upcoming if key == "all" else [
            item for item in upcoming if item.get("platform") == key
        ]
        feeds[key] = len(selected)
    platforms = list(health or [])
    return {
        "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "timezone": STATUS_TIMEZONE,
        "overall": overall_status(platforms),
        "contests_total": len(contests or []),
        "upcoming_total": len(upcoming),
        "quality": check_quality(contests, now=now),
        "feeds": feeds,
        "platforms": platforms,
    }


def _status_cell(label, value, tone):
    return (
        f'<div class="status-cell {tone}"><span class="status-label">{label}</span>'
        f'<span class="status-value">{value}</span></div>'
    )


def build_status_html(status):
    """Render a static, nav-free Chinese maintenance snapshot page from status data."""
    import html

    overall_tone = {"ok": "ok", "degraded": "degraded", "unknown": "unknown"}[status.get("overall", "unknown")]
    overall_text = {"ok": "正常", "degraded": "存在失败平台", "unknown": "无健康数据"}[status.get("overall", "unknown")]
    q = status.get("quality", {})
    rows = []
    for item in status.get("platforms", []):
        error = html.escape(str(item.get("error") or "-"))
        rows.append(
            "<tr>"
            f'<td class="platform">{html.escape(str(item.get("platform", "")))}</td>'
            f'<td class="{html.escape(str(item.get("status", "")))}">{html.escape(str(item.get("status", "")))}</td>'
            f"<td>{item.get('contest_count', 0)}</td>"
            f"<td>{html.escape(str(item.get('checked_at', '')))}</td>"
            f"<td>{error}</td>"
            "</tr>"
        )
    feeds = "".join(
        _status_cell(key, f"{count} 场", "")
        for key, count in sorted(status.get("feeds", {}).items())
    )
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>CodeCal 数据质量看板</title>
<style>
body {{ font-family: 'Space Grotesk', -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif; background: #f8fafc; color: #1e293b; margin: 0; padding: 32px; }}
h1 {{ font-size: 1.6rem; margin: 0 0 4px; }}
.meta {{ color: #64748b; font-size: 0.9rem; margin-bottom: 24px; }}
.card {{ background: #fff; border: 3px solid #1e293b; border-radius: 12px; box-shadow: 6px 6px 0 #1e293b; padding: 20px; margin-bottom: 20px; }}
.card h2 {{ font-size: 1.1rem; margin: 0 0 16px; }}
.badge {{ display: inline-block; padding: 4px 14px; border-radius: 999px; font-weight: 700; border: 3px solid #1e293b; }}
.badge.ok {{ background: #d1fae5; color: #065f46; }}
.badge.degraded {{ background: #fee2e2; color: #991b1b; }}
.badge.unknown {{ background: #e5e7eb; color: #374151; }}
.grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }}
.status-cell {{ border: 2px solid #1e293b; border-radius: 8px; padding: 10px; text-align: center; }}
.status-label {{ display: block; color: #64748b; font-size: 0.8rem; }}
.status-value {{ display: block; font-size: 1.2rem; font-weight: 700; margin-top: 4px; }}
table {{ width: 100%; border-collapse: collapse; }}
th, td {{ border: 2px solid #1e293b; padding: 8px 10px; text-align: left; font-size: 0.9rem; }}
th {{ background: #eef2ff; }}
td.ok {{ color: #065f46; font-weight: 700; }}
td.empty {{ color: #92400e; font-weight: 700; }}
td.failed {{ color: #991b1b; font-weight: 700; }}
td.cached {{ color: #3730a3; font-weight: 700; }}
.note {{ color: #64748b; font-size: 0.85rem; }}
</style>
</head>
<body>
<h1>CodeCal 数据质量看板</h1>
<p class="meta">生成时间：{html.escape(str(status.get('generated_at', '')))} · 时区：{html.escape(str(status.get('timezone', '')))} · 本页由 generate_feeds.py 自动生成，请勿手工编辑</p>
<div class="card">
<h2>整体状态 <span class="badge {overall_tone}">{overall_text}</span></h2>
<div class="grid">
{_status_cell('contests_total', status.get('contests_total', 0), '')}
{_status_cell('upcoming_total', status.get('upcoming_total', 0), '')}
{_status_cell('overall', overall_text, '')}
</div>
</div>
<div class="card">
<h2>订阅源统计</h2>
<div class="grid">
{feeds}
</div>
</div>
<div class="card">
<h2>平台健康</h2>
<table>
<thead><tr><th>平台</th><th>状态</th><th>条数</th><th>检查时间</th><th>错误类别</th></tr></thead>
<tbody>
{''.join(rows) if rows else '<tr><td colspan="5" class="note">无健康数据（尚未运行抓取）</td></tr>'}
</tbody>
</table>
</div>
<div class="card">
<h2>数据质量</h2>
<div class="grid">
{_status_cell('bad_time_format', q.get('bad_time_format', 0), '')}
{_status_cell('missing_fields', q.get('missing_fields', 0), '')}
{_status_cell('duplicate_urls', q.get('duplicate_urls', 0), '')}
{_status_cell('expired_retained', q.get('expired_retained', 0), '')}
</div>
<p class="note">质量检查基于 contests.json：坏时间格式 / 缺必填字段 / 重复 URL / 已过期仍保留的条数。</p>
</div>
</body>
</html>
"""


def write_status(status, output_dir=DEFAULT_OUTPUT_DIR):
    """Write status.json and status.html atomically; skip when unchanged."""
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    changed = 0
    json_path = output_dir / "status.json"
    data = json.dumps(status, ensure_ascii=False, indent=2).encode("utf-8")
    if not json_path.exists() or json_path.read_bytes() != data:
        tmp = json_path.with_suffix(".json.tmp")
        tmp.write_bytes(data)
        os.replace(tmp, json_path)
        changed += 1
    html_path = output_dir / "status.html"
    page = build_status_html(status).encode("utf-8")
    if not html_path.exists() or html_path.read_bytes() != page:
        tmp = html_path.with_suffix(".html.tmp")
        tmp.write_bytes(page)
        os.replace(tmp, html_path)
        changed += 1
    print(f"Wrote status artifacts ({changed} files updated)")
    return changed


def generate_feeds(contests, output_dir=DEFAULT_OUTPUT_DIR, now=None, health=None):
    """Write all.ics and per-platform feeds plus status artifacts; return {feed_key: Path}."""
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    upcoming = filter_future_contests(contests, now=now)
    written = {}
    changed = 0
    for key, filename, calendar_name in FEEDS:
        selected = upcoming if key == "all" else [
            item for item in upcoming if item.get("platform") == key
        ]
        content = build_calendar(selected, calendar_name)
        path = output_dir / filename
        data = content.encode("utf-8")
        if not path.exists() or path.read_bytes() != data:
            path.write_bytes(data)
            changed += 1
        written[key] = path
    print(f"Generated {len(FEEDS)} feeds ({len(upcoming)} upcoming contests, {changed} files updated)")
    status = build_status(contests, health=health, now=now)
    write_status(status, output_dir=output_dir)
    return written


def load_health(output_dir=DEFAULT_OUTPUT_DIR):
    """Load feeds/health.json written by the fetcher; missing/corrupt means no health data."""
    path = Path(output_dir) / "health.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        platforms = data.get("platforms", [])
        return platforms if isinstance(platforms, list) else []
    except (OSError, json.JSONDecodeError, UnicodeDecodeError):
        return []


def main(contests_json=None, output_dir=None):
    contests_path = Path(contests_json) if contests_json else DEFAULT_CONTESTS
    target_dir = Path(output_dir) if output_dir else DEFAULT_OUTPUT_DIR
    data = load_contests(str(contests_path))
    contests = data.get("contests", []) if isinstance(data, dict) else []
    if not isinstance(contests, list):
        contests = []
    return generate_feeds(contests, output_dir=target_dir, health=load_health(target_dir))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate ICS subscription feeds")
    parser.add_argument("--contests", default=None, help="path to contests.json")
    parser.add_argument("--output-dir", default=None, help="output directory (default: feeds/)")
    args = parser.parse_args()
    main(contests_json=args.contests, output_dir=args.output_dir)
