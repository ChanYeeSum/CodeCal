#!/usr/bin/env python3
"""Generate subscribable .ics feeds from contests.json."""
import argparse
import re
from datetime import datetime, timezone
from pathlib import Path

from mailer.utils import SHANGHAI_TZ, load_contests, parse_duration

ROOT = Path(__file__).resolve().parent
DEFAULT_CONTESTS = ROOT / "contests.json"
DEFAULT_OUTPUT_DIR = ROOT / "feeds"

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


def filter_future_contests(contests, now=None):
    """Return future contests with start_dt/end_dt, sorted by start time."""
    now = now or datetime.now(SHANGHAI_TZ)
    result = []
    for contest in contests or []:
        if not isinstance(contest, dict):
            continue
        try:
            raw_start = str(contest.get("start_time", "")).strip()
            start = datetime.strptime(raw_start, "%Y-%m-%d %H:%M:%S")
            start = SHANGHAI_TZ.localize(start)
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


def generate_feeds(contests, output_dir=DEFAULT_OUTPUT_DIR, now=None):
    """Write all.ics and per-platform feeds; return {feed_key: Path}."""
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
    return written


def main(contests_json=None, output_dir=None):
    contests_path = Path(contests_json) if contests_json else DEFAULT_CONTESTS
    target_dir = Path(output_dir) if output_dir else DEFAULT_OUTPUT_DIR
    data = load_contests(str(contests_path))
    contests = data.get("contests", []) if isinstance(data, dict) else []
    if not isinstance(contests, list):
        contests = []
    return generate_feeds(contests, output_dir=target_dir)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate ICS subscription feeds")
    parser.add_argument("--contests", default=None, help="path to contests.json")
    parser.add_argument("--output-dir", default=None, help="output directory (default: feeds/)")
    args = parser.parse_args()
    main(contests_json=args.contests, output_dir=args.output_dir)
