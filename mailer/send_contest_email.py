"""Send contest schedule emails based on contests.json."""
import json
import smtplib
import socket
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.base import MIMEBase
from email import encoders
from pathlib import Path
from typing import List, Dict
from datetime import datetime, timezone
import re
import argparse

from .utils import (
    load_contests,
    filter_next_hours,
    build_email_text,
    window_label,
    SHANGHAI_TZ,
)
from .templates import build_html_email


CONFIG_PATH = Path(__file__).parent / "config.json"


def load_config(path: Path = CONFIG_PATH) -> dict:
    if not path.exists():
        return {}
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def format_subject(template: str, now: datetime = None) -> str:
    now = now or datetime.now(SHANGHAI_TZ)
    return template.replace("{{date}}", now.strftime("%Y-%m-%d"))


def _escape_ics_text(value: str) -> str:
    return (
        str(value)
        .replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
        .replace("\r", "\\n")
    )


def _to_utc_ics(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = SHANGHAI_TZ.localize(dt)
    return dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def generate_ics(contests: List[Dict]) -> str:
    """Generate .ics calendar content for the given contests."""
    lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//CodeCal//Contest Calendar//ZH-CN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:CodeCal今日比赛',
        'X-WR-TIMEZONE:Asia/Shanghai'
    ]

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    for c in contests or []:
        try:
            start_dt = c["start_dt"]
            end_dt = c["end_dt"]
            uid = re.sub(r'[^a-zA-Z0-9]', '_', c.get("url", "")) + "@codecal"

            lines.append('BEGIN:VEVENT')
            lines.append(f'UID:{uid}')
            lines.append(f'DTSTAMP:{stamp}')
            lines.append(f'DTSTART:{_to_utc_ics(start_dt)}')
            lines.append(f'DTEND:{_to_utc_ics(end_dt)}')
            lines.append(f'SUMMARY:{_escape_ics_text(c.get("name", ""))}')
            desc = f'平台：{c.get("platform", "")}\n比赛链接：{c.get("url", "")}'
            lines.append(f'DESCRIPTION:{_escape_ics_text(desc)}')
            lines.append(f'URL:{c.get("url", "")}')
            lines.append('END:VEVENT')
        except Exception as e:
            print(f"Warning: skip contest in ics generation: {c.get('name')} - {e}")
            continue

    lines.append('END:VCALENDAR')
    return "\r\n".join(lines)


def send_email(smtp_cfg: dict, subject: str, text_body: str, html_body: str, to_addrs: List[str], ics_content: str = None):
    msg = MIMEMultipart("alternative")
    msg["From"] = smtp_cfg.get("from")
    msg["To"] = ", ".join(to_addrs)
    msg["Subject"] = subject
    
    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    if ics_content:
        ics_part = MIMEBase("text", "calendar", method="PUBLISH", name="codecal-today.ics")
        ics_part.set_payload(ics_content.encode("utf-8"))
        encoders.encode_base64(ics_part)
        ics_part.add_header("Content-Disposition", "attachment; filename=\"codecal-today.ics\"")
        msg.attach(ics_part)

    use_ssl = smtp_cfg.get("use_ssl", False)
    port = smtp_cfg.get("port", 465 if use_ssl else 587)
    timeout = smtp_cfg.get("timeout", 30)
    
    print(f"[INFO] 正在连接 SMTP 服务器: {smtp_cfg['host']}:{port}")
    print(f"[INFO] 使用 SSL: {use_ssl}, 超时: {timeout}秒")
    
    server = None
    try:
        if use_ssl:
            server = smtplib.SMTP_SSL(smtp_cfg["host"], port, timeout=timeout)
        else:
            server = smtplib.SMTP(smtp_cfg["host"], port, timeout=timeout)
            server.starttls()
        
        print(f"[INFO] 已连接到 SMTP 服务器，正在登录...")
        server.login(smtp_cfg["username"], smtp_cfg["password"])
        print(f"[INFO] 登录成功，正在发送邮件到: {to_addrs}")
        
        server.sendmail(smtp_cfg.get("from"), to_addrs, msg.as_string())
        print("[INFO] 邮件发送成功!")
    except smtplib.SMTPAuthenticationError:
        print("[错误] SMTP 认证失败：用户名或密码错误")
        raise
    except socket.timeout:
        print(f"[错误] 连接超时：无法在 {timeout} 秒内连接到 {smtp_cfg['host']}:{port}")
        raise
    except Exception as e:
        print(f"[错误] 发送失败: {str(e)}")
        raise
    finally:
        if server is not None:
            try:
                server.quit()
            except Exception:
                pass  # 忽略关闭连接时的错误


def main(contests_json_path: str = None, dry_run: bool = True,
         hours: int = 24, subject_template: str = None):
    """主入口。任何内部异常都会被兜底，避免邮件发送失败导致整个 workflow 失败。"""
    try:
        hours = int(hours)
        if hours <= 0:
            hours = 24
        label = window_label(hours)
        base = Path(__file__).parent.parent
        cj = base / "contests.json" if contests_json_path is None else Path(contests_json_path)
        data = load_contests(str(cj))
        upcoming = filter_next_hours(data.get("contests", []), hours)
        body = build_email_text(upcoming, label=label)
        ics_content = generate_ics(upcoming) if upcoming else None
        html_body = build_html_email(upcoming, ics_content=ics_content, label=label)
        cnt = len(upcoming)
        if hours == 24:
            title = "今天有{}场比赛".format(cnt) if cnt > 0 else "未来24小时内无比赛"
        else:
            scope = label[2:] if label.startswith("未来") else label
            title = f"{scope}有{cnt}场比赛" if cnt > 0 else f"{label}无比赛"
        cfg = load_config()
        smtp = cfg.get("smtp")
        to_addrs = cfg.get("to", [])
        default_subject = f"[CodeCal比赛提醒]{title} -{datetime.now(SHANGHAI_TZ).strftime('%Y-%m-%d')}  "
        subject_tmpl = subject_template if subject_template is not None else cfg.get("subject", default_subject)
        subject = format_subject(subject_tmpl)

        if not smtp or not to_addrs:
            print("[INFO] SMTP 配置或收件人未设置，进入 dry-run 模式，打印邮件内容：\n")
            print("Subject:", subject)
            print("Text Body:\n", body)
            print("\nHTML Body 已生成（支持彩色标签和可点击链接）")
            if ics_content:
                print(f"\n.ics 附件内容已生成（{len(upcoming)} 场比赛）:")
                print(ics_content[:200] + "..." if len(ics_content) > 200 else ics_content)
            return

        if dry_run:
            print("[DRY RUN] 未实际发送，邮件将发送到:", to_addrs)
            print("Subject:", subject)
            print("Text Body:\n", body)
            print("\nHTML Body 已生成（支持彩色标签和可点击链接）")
            if ics_content:
                print(f"\n.ics 附件内容已生成（{len(upcoming)} 场比赛）:")
            return

        try:
            send_email(smtp, subject, body, html_body, to_addrs, ics_content=ics_content)
            print("邮件已发送（或尝试发送）。")
        except Exception as e:
            print(f"[ERROR] 邮件发送失败，但不阻塞后续流程: {e}")
    except Exception as e:
        print(f"[ERROR] mailer 主流程异常，已兜底: {e}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--contests", help="contests.json path", default=None)
    parser.add_argument("--send", action="store_true", help="Actually send emails. If not provided runs dry-run")
    parser.add_argument("--hours", type=int, default=24, help="Look-ahead window in hours (default 24; weekly = 168)")
    parser.add_argument("--subject", default=None, help="Subject template override; supports {{date}}")
    args = parser.parse_args()
    main(
        contests_json_path=args.contests,
        dry_run=not args.send,
        hours=args.hours,
        subject_template=args.subject,
    )
