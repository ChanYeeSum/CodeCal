import contextlib
import io
import json
import sys
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from mailer import send_contest_email
from mailer.send_contest_email import format_subject, generate_ics
from mailer.templates import format_contest_html
from mailer.utils import (
    SHANGHAI_TZ,
    build_email_text,
    filter_next_24h,
    filter_next_hours,
    parse_duration,
    window_label,
)


class MailerTests(unittest.TestCase):
    def test_parse_duration(self):
        self.assertEqual(parse_duration("1小时30分钟"), timedelta(minutes=90))
        self.assertEqual(parse_duration("2小时"), timedelta(hours=2))
        self.assertEqual(parse_duration("45分钟"), timedelta(minutes=45))
        self.assertEqual(parse_duration("abc小时"), timedelta(hours=2))

    def test_filter_next_24h(self):
        now = SHANGHAI_TZ.localize(datetime(2026, 1, 1, 0, 0))
        contests = [
            {"name": "past", "start_time": "2025-12-31 22:00:00", "duration": "2小时"},
            {"name": "later", "start_time": "2026-01-01 10:00:00", "duration": "2小时"},
            {"name": "earlier", "start_time": "2026-01-01 08:00:00", "duration": "2小时"},
            {"name": "outside", "start_time": "2026-01-02 10:00:00", "duration": "2小时"},
        ]
        with patch("mailer.utils._now_shanghai", return_value=now):
            result = filter_next_24h(contests)
        self.assertEqual([c["name"] for c in result], ["earlier", "later"])
        self.assertIn("start_dt", result[0])
        self.assertIn("end_dt", result[0])

    def test_format_subject(self):
        now = SHANGHAI_TZ.localize(datetime(2026, 12, 28, 1, 0))
        self.assertEqual(
            format_subject("比赛提醒 - {{date}}", now=now),
            "比赛提醒 - 2026-12-28",
        )

    def test_generate_ics_timezone(self):
        start_dt = SHANGHAI_TZ.localize(datetime(2026, 1, 1, 20, 0))
        end_dt = start_dt + timedelta(hours=2)
        contests = [{
            "name": "Sample",
            "platform": "Codeforces",
            "url": "https://codeforces.com/contest/1",
            "start_dt": start_dt,
            "end_dt": end_dt,
        }]
        ics = generate_ics(contests)
        self.assertIn("DTSTART:20260101T120000Z", ics)
        self.assertIn("DTEND:20260101T140000Z", ics)
        self.assertRegex(ics, r"DTSTAMP:\d{8}T\d{6}Z")

    def test_generate_ics_escaping(self):
        start_dt = SHANGHAI_TZ.localize(datetime(2026, 1, 1, 20, 0))
        end_dt = start_dt + timedelta(hours=2)
        contests = [{
            "name": "A,B;C",
            "platform": "NowCoder",
            "url": "https://ac.nowcoder.com/acm/contest/1",
            "start_dt": start_dt,
            "end_dt": end_dt,
        }]
        ics = generate_ics(contests)
        self.assertIn(r"SUMMARY:A\,B\;C", ics)
        self.assertIn(r"DESCRIPTION:平台：NowCoder\n比赛链接：https://ac.nowcoder.com/acm/contest/1", ics)

    def test_format_contest_html_escaping(self):
        contest = {
            "name": "<img src=x onerror=alert(1)>",
            "platform": 'Code"forces',
            "duration": "<b>x</b>",
            "url": "javascript:alert(1)",
            "start_dt": SHANGHAI_TZ.localize(datetime(2026, 1, 1, 20, 0)),
            "end_dt": SHANGHAI_TZ.localize(datetime(2026, 1, 1, 22, 0)),
        }
        html_out = format_contest_html(contest)
        self.assertNotIn("<img", html_out)
        self.assertNotIn("<b>", html_out)
        self.assertIn("&lt;img", html_out)
        self.assertIn("&quot;", html_out)
        self.assertIn('href="#"', html_out)

    def test_main_dry_run_smoke(self):
        with tempfile.TemporaryDirectory() as tmp:
            contests_path = Path(tmp) / "contests.json"
            contests_path.write_text(json.dumps({"contests": []}), encoding="utf-8")
            out = io.StringIO()
            with patch.object(send_contest_email, "load_config", return_value={}), \
                    contextlib.redirect_stdout(out):
                send_contest_email.main(contests_json_path=str(contests_path), dry_run=True)
            self.assertIn("Subject:", out.getvalue())

    def test_filter_next_hours_window(self):
        now = SHANGHAI_TZ.localize(datetime(2026, 1, 1, 0, 0))
        contests = [
            {"name": "in3days", "start_time": "2026-01-04 10:00:00", "duration": "2小时"},
            {"name": "ongoing", "start_time": "2025-12-31 23:00:00", "duration": "3小时"},
            {"name": "within24h", "start_time": "2026-01-01 10:00:00", "duration": "2小时"},
        ]
        with patch("mailer.utils._now_shanghai", return_value=now):
            day = filter_next_hours(contests, 24)
            week = filter_next_hours(contests, 168)
        self.assertEqual([c["name"] for c in day], ["ongoing", "within24h"])
        self.assertEqual([c["name"] for c in week], ["ongoing", "within24h", "in3days"])

    def test_build_email_text_custom_label(self):
        self.assertIn("未来7天内没有检测到新的比赛。", build_email_text([], label="未来7天内"))
        start_dt = SHANGHAI_TZ.localize(datetime(2026, 1, 1, 20, 0))
        contests = [{
            "name": "Weekly Contest",
            "platform": "Codeforces",
            "duration": "2小时",
            "url": "https://codeforces.com/contest/1",
            "start_dt": start_dt,
            "end_dt": start_dt + timedelta(hours=2),
        }]
        self.assertIn("以下为未来7天内的比赛日程", build_email_text(contests, label="未来7天内"))

    def test_window_label(self):
        self.assertEqual(window_label(24), "未来24小时内")
        self.assertEqual(window_label(168), "未来7天内")
        self.assertEqual(window_label(36), "未来36小时内")

    def test_main_weekly_dry_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            contests_path = Path(tmp) / "contests.json"
            start_time = (datetime.now(SHANGHAI_TZ) + timedelta(days=3)).strftime("%Y-%m-%d %H:%M:%S")
            contests_path.write_text(json.dumps({"contests": [{
                "name": "Weekly Smoke Contest",
                "platform": "Codeforces",
                "start_time": start_time,
                "duration": "2小时",
                "url": "https://codeforces.com/contest/1",
            }]}), encoding="utf-8")
            out = io.StringIO()
            with patch.object(send_contest_email, "load_config", return_value={}), \
                    contextlib.redirect_stdout(out):
                send_contest_email.main(
                    contests_json_path=str(contests_path),
                    dry_run=True,
                    hours=168,
                    subject_template="周报 - {{date}}",
                )
            output = out.getvalue()
            self.assertIn("周报 - ", output)
            self.assertIn("Weekly Smoke Contest", output)
            self.assertIn("未来7天内", output)


if __name__ == "__main__":
    unittest.main()
