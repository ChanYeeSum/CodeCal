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
from mailer.send_contest_email import build_groups, format_subject, generate_ics, main
from mailer.templates import build_html_email, format_contest_html
from mailer.utils import (
    SHANGHAI_TZ,
    build_email_text,
    filter_by_platforms,
    filter_next_24h,
    filter_next_hours,
    group_by_platform,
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


    def test_filter_by_platforms_and_group(self):
        contests = [
            {"platform": "Codeforces", "name": "A"},
            {"platform": "AtCoder", "name": "B"},
            {"platform": "Codeforces", "name": "C"},
        ]
        self.assertEqual([c["name"] for c in filter_by_platforms(contests, ["Codeforces"])], ["A", "C"])
        self.assertEqual(len(filter_by_platforms(contests, [])), 3)
        self.assertEqual(len(filter_by_platforms(contests, None)), 3)
        grouped = group_by_platform(contests)
        self.assertEqual(sorted(grouped.keys()), ["AtCoder", "Codeforces"])
        self.assertEqual([c["name"] for c in grouped["Codeforces"]], ["A", "C"])

    def test_grouped_html_email(self):
        start_dt = SHANGHAI_TZ.localize(datetime(2026, 1, 1, 20, 0))
        contests = [
            {"name": "CF", "platform": "Codeforces", "duration": "2小时",
             "url": "https://codeforces.com/contest/1", "start_dt": start_dt,
             "end_dt": start_dt + timedelta(hours=2)},
            {"name": "AC", "platform": "AtCoder", "duration": "2小时",
             "url": "https://atcoder.jp/contests/abc1", "start_dt": start_dt,
             "end_dt": start_dt + timedelta(hours=2)},
        ]
        out = build_html_email(contests, grouped=group_by_platform(contests))
        self.assertIn("platform-group-title", out)
        self.assertIn("Codeforces", out)
        self.assertIn("AtCoder", out)
        self.assertLess(out.index("AtCoder"), out.index("Codeforces"))  # 平台分节排序

    def test_build_groups_legacy_compat(self):
        cfg = {"to": ["a@example.com"], "subject": "提醒 - {{date}}", "filters": {"platforms": []}}
        groups, warnings = build_groups(cfg, hours=24)
        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]["to"], ["a@example.com"])
        self.assertIsNone(groups[0]["platforms"])
        self.assertEqual(groups[0]["subject"], "提醒 - {{date}}")
        self.assertEqual(warnings, [])

    def test_build_groups_filters_platforms(self):
        cfg = {
            "to": ["a@example.com"],
            "filters": {"platforms": ["Codeforces", "UnknownX"]},
        }
        groups, warnings = build_groups(cfg, hours=24)
        self.assertEqual(groups[0]["platforms"], ["Codeforces"])
        self.assertTrue(any("UnknownX" in w for w in warnings))

    def test_build_groups_subscriptions(self):
        cfg = {
            "to": ["legacy@example.com"],
            "subscriptions": [
                {"to": ["cf@example.com"], "platforms": ["Codeforces"], "hours": 24, "subject": "CF日报"},
                {"to": ["ac@example.com", ""], "platforms": ["AtCoder"], "hours": 168, "send_ics": False},
                {"to": ["bad@example.com"], "hours": 48},  # 非法小时
                {"to": [], "hours": 24},                    # 空收件人
            ],
        }
        groups, warnings = build_groups(cfg, hours=24)
        self.assertEqual(len(groups), 2)
        self.assertEqual(groups[0]["to"], ["cf@example.com"])
        self.assertEqual(groups[0]["platforms"], ["Codeforces"])
        self.assertEqual(groups[0]["hours"], 24)
        self.assertEqual(groups[1]["to"], ["ac@example.com"])
        self.assertEqual(groups[1]["hours"], 168)
        self.assertFalse(groups[1]["send_ics"])
        self.assertNotIn("legacy@example.com", [a for g in groups for a in g["to"]])
        self.assertTrue(any("hours" in w for w in warnings))
        self.assertTrue(any("空收件人" in w for w in warnings))
        self.assertTrue(any("空收件人" in w for w in warnings))

    def test_main_dry_run_multiple_groups(self):
        with tempfile.TemporaryDirectory() as tmp:
            contests_path = Path(tmp) / "contests.json"
            start_time = (datetime.now(SHANGHAI_TZ) + timedelta(hours=6)).strftime("%Y-%m-%d %H:%M:%S")
            contests_path.write_text(json.dumps({"contests": [{
                "name": "CF Soon", "platform": "Codeforces", "start_time": start_time,
                "duration": "2小时", "url": "https://codeforces.com/contest/1",
            }]}), encoding="utf-8")
            cfg = {
                "smtp": {"host": "smtp.example.com", "from": "a@example.com"},
                "to": ["legacy@example.com"],
                "subscriptions": [
                    {"to": ["cf@example.com"], "platforms": ["Codeforces"], "hours": 24, "subject": "CF-{{date}}"},
                    {"to": ["ac@example.com"], "platforms": ["AtCoder"], "hours": 24, "subject": "AC-{{date}}"},
                ],
            }
            out = io.StringIO()
            with patch.object(send_contest_email, "load_config", return_value=cfg), \
                    contextlib.redirect_stdout(out):
                main(contests_json_path=str(contests_path), dry_run=True)
            text = out.getvalue()
            self.assertIn("cf@example.com", text)
            self.assertIn("ac@example.com", text)
            self.assertIn("CF Soon", text)
            self.assertIn("CF-", text)
            self.assertIn("AC-", text)
            self.assertNotIn("legacy@example.com", text)

    def test_send_email_called_per_group(self):
        with tempfile.TemporaryDirectory() as tmp:
            contests_path = Path(tmp) / "contests.json"
            start_time = (datetime.now(SHANGHAI_TZ) + timedelta(hours=6)).strftime("%Y-%m-%d %H:%M:%S")
            contests_path.write_text(json.dumps({"contests": [{
                "name": "CF Soon", "platform": "Codeforces", "start_time": start_time,
                "duration": "2小时", "url": "https://codeforces.com/contest/1",
            }]}), encoding="utf-8")
            cfg = {
                "smtp": {"host": "smtp.example.com", "from": "a@example.com"},
                "subscriptions": [
                    {"to": ["cf@example.com"], "platforms": ["Codeforces"], "hours": 24},
                    {"to": ["ac@example.com"], "platforms": ["AtCoder"], "hours": 24},
                ],
            }
            calls = []
            with patch.object(send_contest_email, "load_config", return_value=cfg), \
                    patch.object(send_contest_email, "send_email", side_effect=lambda *a, **k: calls.append((a, k))):
                main(contests_json_path=str(contests_path), dry_run=False)
            sent_recipients = [c[0][4] for c in calls]
            self.assertIn(["cf@example.com"], sent_recipients)
            self.assertIn(["ac@example.com"], sent_recipients)
            # ICS 附件只包含过滤后比赛
            for args, kwargs in calls:
                ics = kwargs.get("ics_content")
                if ics:
                    self.assertIn("CF Soon", ics)
                    self.assertNotIn("AtCoder", ics)


if __name__ == "__main__":
    unittest.main()
