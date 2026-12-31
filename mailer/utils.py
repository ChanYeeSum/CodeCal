import json
from datetime import datetime, timedelta, timezone
from typing import List, Dict

import pytz

SHANGHAI_TZ = pytz.timezone("Asia/Shanghai")
UTC_TZ = timezone.utc
KNOWN_PLATFORMS = ("Codeforces", "LeetCode", "NowCoder", "luogu", "AtCoder")


def _parse_utc_start(raw_start):
    """解析 contests.json 中的 UTC ISO 8601 字符串，返回带时区的 datetime。"""
    try:
        dt = datetime.strptime(raw_start, "%Y-%m-%dT%H:%M:%SZ")
        return dt.replace(tzinfo=UTC_TZ)
    except (TypeError, ValueError):
        return None


def filter_by_platforms(contests: List[Dict], platforms) -> List[Dict]:
    """按平台白名单过滤；platforms 为空或 None 表示全部平台。"""
    if platforms is None:
        return list(contests or [])
    allowed = set(platforms or [])
    if not allowed:
        return list(contests or [])
    return [c for c in (contests or []) if c.get("platform") in allowed]


def group_by_platform(contests: List[Dict]) -> Dict[str, List[Dict]]:
    """按平台分组，保持每组内原有顺序。"""
    grouped: Dict[str, List[Dict]] = {}
    for c in contests or []:
        platform = str(c.get("platform") or "其他")
        grouped.setdefault(platform, []).append(c)
    return grouped


def load_contests(path: str) -> Dict:
    """加载比赛数据，文件缺失或格式错误时返回空结构，不抛异常。"""
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return {"contests": []}
        return data
    except FileNotFoundError:
        print(f"Warning: contests file not found: {path}")
        return {"contests": []}
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        print(f"Warning: failed to parse contests file {path}: {e}")
        return {"contests": []}
    except Exception as e:
        print(f"Warning: unexpected error loading contests {path}: {e}")
        return {"contests": []}


def _now_shanghai() -> datetime:
    """当前上海时间（带时区），contests.json 中的时间也为上海时间。"""
    return datetime.now(SHANGHAI_TZ)


def filter_upcoming(contests: List[Dict], within_days: int = 3) -> List[Dict]:
    """Return contests within the next `within_days` days from now."""
    try:
        now = _now_shanghai()
        end = now + timedelta(days=within_days)
        out = []
        for c in contests or []:
            try:
                st = _parse_utc_start(c["start_time"])
                if st is None:
                    continue
            except Exception:
                continue
            if now <= st <= end:
                out.append({**c, "start_dt": st})
        out.sort(key=lambda x: x["start_dt"])
        return out
    except Exception as e:
        print(f"Warning: filter_upcoming failed: {e}")
        return []


def parse_duration(duration: str) -> timedelta:
    """解析比赛时长字符串为 timedelta 对象"""
    try:
        hours = minutes = 0
        if "小时" in duration and "分钟" in duration:
            h, m = duration.split("小时")
            hours = int(h)
            minutes = int(m.replace("分钟", ""))
        elif "小时" in duration:
            hours = int(duration.replace("小时", ""))
        elif "分钟" in duration:
            minutes = int(duration.replace("分钟", ""))
        return timedelta(hours=hours, minutes=minutes)
    except (ValueError, AttributeError):
        return timedelta(hours=2)  # 默认时长 2 小时

def window_label(hours: int) -> str:
    """把小时数转成邮件里使用的中文窗口描述。"""
    if hours == 24:
        return "未来24小时内"
    if hours % 24 == 0:
        return f"未来{hours // 24}天内"
    return f"未来{hours}小时内"


def filter_next_hours(contests: List[Dict], hours: int = 24) -> List[Dict]:
    """筛选未来 hours 小时内的且结束时间在当前时间之后的比赛"""
    try:
        now = _now_shanghai()
        end_window = now + timedelta(hours=hours)
        out = []
        
        for c in contests or []:
            try:
                start_time = _parse_utc_start(c["start_time"])
                if start_time is None:
                    continue
                duration = parse_duration(c["duration"])
                end_time = start_time + duration
                
                # 比赛开始时间在窗口内，且结束时间在当前时间之后
                if start_time <= end_window and end_time > now:
                    out.append({
                        **c,
                        "start_dt": start_time,
                        "end_dt": end_time
                    })
            except Exception as e:
                print(f"Warning: 无法解析比赛时间: {c.get('name')} - {str(e)}")
                continue
        
        # 按开始时间排序
        out.sort(key=lambda x: x["start_dt"])
        return out
    except Exception as e:
        print(f"Warning: filter_next_hours failed: {e}")
        return []


def filter_next_24h(contests: List[Dict]) -> List[Dict]:
    """筛选未来 24 小时内的比赛（兼容旧接口）。"""
    return filter_next_hours(contests, 24)


def format_contest(c: Dict) -> str:
    lines = [
        f"平台: {c.get('platform', '')}",
        f"名称: {c.get('name', '')}",
        f"开始时间: {c['start_dt'].strftime('%Y-%m-%d %H:%M:%S')}",
        f"结束时间: {c['end_dt'].strftime('%Y-%m-%d %H:%M:%S')}",
        f"时长: {c.get('duration', '')}",
        f"链接: {c.get('url', '')}",
    ]
    return "\n".join(lines)


def build_email_text(contests: List[Dict], label: str = "未来24小时内") -> str:
    if not contests:
        return f"{label}没有检测到新的比赛。"
    parts = [f"以下为{label}的比赛日程：\n"]
    for i, c in enumerate(contests, 1):
        parts.append(f"{i}. {c.get('name')} ({c.get('platform')})")
        parts.append(f"   开始: {c.get('start_dt').strftime('%Y-%m-%d %H:%M:%S')}")
        parts.append(f"   时长: {c.get('duration')}")
        parts.append(f"   链接: {c.get('url')}")
        parts.append("")
    return "\n".join(parts)
