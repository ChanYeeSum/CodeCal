import sys
import json
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from generate_feeds import (
    build_calendar,
    build_status,
    check_quality,
    filter_future_contests,
    generate_feeds,
    main,
    write_status,
)
from mailer.utils import SHANGHAI_TZ


class TestGenerateFeeds(unittest.TestCase):
    def _now(self):
        return SHANGHAI_TZ.localize(datetime(2026, 1, 1, 0, 0, 0))

    def _contest(self, **overrides):
        contest = {
            "platform": "Codeforces",
            "name": "Sample Contest",
            "start_time": "2026-01-01 20:00:00",
            "duration": "2小时0分钟",
            "url": "https://example.com/contest/1",
        }
        contest.update(overrides)
        return contest

    def test_filter_future_contests_filters_and_sorts(self):
        now = self._now()
        contests = [
            self._contest(name="Past", start_time="2025-12-31 20:00:00", url="https://example.com/past"),
            self._contest(name="Bad time", start_time="not-a-date", url="https://example.com/bad"),
            self._contest(name="Later", start_time="2026-01-03 20:00:00", url="https://example.com/later"),
            self._contest(name="Earlier", start_time="2026-01-02 20:00:00", url="https://example.com/earlier"),
        ]
        result = filter_future_contests(contests, now=now)
        self.assertEqual([c["name"] for c in result], ["Earlier", "Later"])
        self.assertIn("start_dt", result[0])
        self.assertIn("end_dt", result[0])

    def test_build_calendar_utc_and_escaping(self):
        start = SHANGHAI_TZ.localize(datetime(2026, 1, 1, 20, 0, 0))
        contest = {
            "platform": "NowCoder",
            "name": "A,B;C",
            "url": "https://ac.nowcoder.com/acm/contest/1",
            "start_dt": start,
            "end_dt": start + timedelta(hours=2),
        }
        ics = build_calendar([contest], "CodeCal 测试")
        self.assertIn("DTSTART:20260101T120000Z", ics)
        self.assertIn("DTEND:20260101T140000Z", ics)
        self.assertIn(r"SUMMARY:A\,B\;C", ics)
        self.assertIn(
            r"DESCRIPTION:平台：NowCoder\n比赛链接：https://ac.nowcoder.com/acm/contest/1",
            ics,
        )
        self.assertIn("REFRESH-INTERVAL;VALUE=DURATION:PT1H", ics)
        self.assertIn("X-WR-CALNAME:CodeCal 测试", ics)

    def test_generate_feeds_writes_all_and_platform_files(self):
        now = self._now()
        contests = [
            self._contest(name="CF Contest", url="https://codeforces.com/contest/1"),
            self._contest(
                platform="AtCoder",
                name="AtCoder Contest",
                url="https://atcoder.jp/contests/1",
                start_time="2026-01-02 20:00:00",
            ),
        ]
        with tempfile.TemporaryDirectory() as tmpdir:
            out = Path(tmpdir)
            generate_feeds(contests, output_dir=out, now=now)
            names = sorted(p.name for p in out.iterdir())
            self.assertEqual(
                names,
                [
                    "all.ics",
                    "atcoder.ics",
                    "codeforces.ics",
                    "leetcode.ics",
                    "luogu.ics",
                    "nowcoder.ics",
                    "status.html",
                    "status.json",
                ],
            )
            cf = (out / "codeforces.ics").read_text(encoding="utf-8")
            all_feed = (out / "all.ics").read_text(encoding="utf-8")
            leetcode = (out / "leetcode.ics").read_text(encoding="utf-8")
            self.assertIn("CF Contest", cf)
            self.assertNotIn("AtCoder Contest", cf)
            self.assertIn("CF Contest", all_feed)
            self.assertIn("AtCoder Contest", all_feed)
            self.assertIn("BEGIN:VCALENDAR", leetcode)
            self.assertIn("END:VCALENDAR", leetcode)
            self.assertNotIn("BEGIN:VEVENT", leetcode)

    def test_generate_feeds_excludes_past(self):
        now = self._now()
        contests = [
            self._contest(name="Old Contest", start_time="2025-12-31 20:00:00", url="https://example.com/old"),
        ]
        with tempfile.TemporaryDirectory() as tmpdir:
            out = Path(tmpdir)
            generate_feeds(contests, output_dir=out, now=now)
            all_feed = (out / "all.ics").read_text(encoding="utf-8")
            self.assertNotIn("Old Contest", all_feed)
            self.assertNotIn("BEGIN:VEVENT", all_feed)

    def test_main_with_bad_json_writes_empty_feeds(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            contests_path = tmp / "contests.json"
            contests_path.write_text("{bad json", encoding="utf-8")
            out = tmp / "feeds"
            main(contests_json=str(contests_path), output_dir=str(out))
            names = sorted(p.name for p in out.iterdir())
            self.assertEqual(names, ["all.ics", "atcoder.ics", "codeforces.ics", "leetcode.ics", "luogu.ics", "nowcoder.ics", "status.html", "status.json"])
            all_feed = (out / "all.ics").read_text(encoding="utf-8")
            self.assertIn("BEGIN:VCALENDAR", all_feed)
            self.assertNotIn("BEGIN:VEVENT", all_feed)

    def test_check_quality_counts_issues(self):
        now = self._now()
        contests = [
            self._contest(name="Good", start_time="2026-01-02 20:00:00"),
            self._contest(name="Bad time", start_time="not-a-date"),
            self._contest(name="Missing", url=""),
            self._contest(name="Duplicate", start_time="2026-01-02 20:00:00", url="https://example.com/dup"),
            self._contest(name="Duplicate again", start_time="2026-01-02 20:00:00", url="https://example.com/dup"),
            self._contest(name="Expired", start_time="2025-12-31 20:00:00", url="https://example.com/expired"),
        ]
        quality = check_quality(contests, now=now)
        self.assertEqual(quality["total"], 6)
        self.assertEqual(quality["bad_time_format"], 1)
        self.assertEqual(quality["missing_fields"], 1)
        self.assertEqual(quality["duplicate_urls"], 1)
        self.assertEqual(quality["expired_retained"], 1)

    def test_build_status_without_health_is_unknown(self):
        now = self._now()
        status = build_status([self._contest()], health=None, now=now)
        self.assertEqual(status["overall"], "unknown")
        self.assertEqual(status["timezone"], "Asia/Shanghai")
        self.assertEqual(status["feeds"]["all"], 1)
        self.assertEqual(status["quality"]["total"], 1)

    def test_build_status_degraded_with_failed_platform(self):
        now = self._now()
        health = [{"platform": "Codeforces", "status": "failed", "contest_count": 0, "checked_at": "2026-01-01 00:00:00", "error": "timeout"}]
        status = build_status([self._contest()], health=health, now=now)
        self.assertEqual(status["overall"], "degraded")
        self.assertEqual(status["platforms"][0]["error"], "timeout")

    def test_write_status_creates_json_and_html(self):
        now = self._now()
        status = build_status([self._contest()], health=[{"platform": "Codeforces", "status": "ok", "contest_count": 1, "checked_at": "2026-01-01 00:00:00"}], now=now)
        with tempfile.TemporaryDirectory() as tmpdir:
            out = Path(tmpdir)
            write_status(status, output_dir=out)
            data = json.loads((out / "status.json").read_text(encoding="utf-8"))
            self.assertEqual(data["overall"], "ok")
            page = (out / "status.html").read_text(encoding="utf-8")
            self.assertIn("CodeCal 数据质量看板", page)
            self.assertIn("平台健康", page)

    def test_write_status_unchanged_skips(self):
        now = self._now()
        status = build_status([self._contest()], health=None, now=now)
        with tempfile.TemporaryDirectory() as tmpdir:
            out = Path(tmpdir)
            first = write_status(status, output_dir=out)
            mtime = (out / "status.json").stat().st_mtime
            second = write_status(status, output_dir=out)
            self.assertEqual(first, 2)
            self.assertEqual(second, 0)
            self.assertEqual((out / "status.json").stat().st_mtime, mtime)

    def test_generate_feeds_writes_status_artifacts(self):
        now = self._now()
        with tempfile.TemporaryDirectory() as tmpdir:
            out = Path(tmpdir)
            generate_feeds([self._contest()], output_dir=out, now=now)
            data = json.loads((out / "status.json").read_text(encoding="utf-8"))
            self.assertEqual(data["overall"], "unknown")
            self.assertIn("status.html", [p.name for p in out.iterdir()])


if __name__ == "__main__":
    unittest.main()
