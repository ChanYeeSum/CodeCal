import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import datetime
import json
import tempfile
import unittest
from unittest.mock import patch, MagicMock

import requests

from contest_fetcher import ContestFetcher, categorize_error


class TestContestFetcher(unittest.TestCase):

    def setUp(self):
        self.fetcher = ContestFetcher()

    def test_codeforces_timeout_returns_empty(self):
        with patch("contest_fetcher.requests.get", side_effect=requests.exceptions.Timeout("timed out")):
            result = self.fetcher.fetch_codeforces_contests()
        self.assertEqual(result, [])

    def test_safe_fetch_catches_exception(self):
        def boom():
            raise RuntimeError("boom")

        result = self.fetcher._safe_fetch("TestPlatform", boom)
        self.assertEqual(result, [])

    def test_save_empty_keeps_existing(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_file = Path(tmpdir) / "contests.json"
            tmp_file.write_text('{"last_updated": "2026-01-01 00:00:00", "contests": [{"platform": "X", "name": "Old"}]}', encoding="utf-8")
            self.fetcher.output_file = str(tmp_file)
            result = self.fetcher.save_contests([])
            self.assertFalse(result)
            data = json.loads(tmp_file.read_text(encoding="utf-8"))
            self.assertEqual(data["contests"], [{"platform": "X", "name": "Old"}])
            self.assertEqual(data["last_updated"], "2026-01-01 00:00:00")

    def test_save_unchanged_skips(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_file = Path(tmpdir) / "contests.json"
            contests = [{"platform": "X", "name": "Contest 1", "start_time": "2026-01-01 00:00:00", "duration": "1小时0分钟", "url": "https://example.com"}]
            self.fetcher.output_file = str(tmp_file)

            # 第一次：文件不存在，应写入并返回 True
            first = self.fetcher.save_contests(contests)
            self.assertTrue(first)

            # 第二次：数据未变化，应跳过并返回 False，文件 mtime/last_updated 不变
            mtime_before = tmp_file.stat().st_mtime
            data_before = json.loads(tmp_file.read_text(encoding="utf-8"))
            second = self.fetcher.save_contests(contests)
            self.assertFalse(second)
            mtime_after = tmp_file.stat().st_mtime
            self.assertEqual(mtime_before, mtime_after)

            data = json.loads(tmp_file.read_text(encoding="utf-8"))
            self.assertEqual(data["last_updated"], data_before["last_updated"])
            self.assertEqual(data["contests"], contests)

    def test_save_writes_valid_json(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_file = Path(tmpdir) / "contests.json"
            self.fetcher.output_file = str(tmp_file)
            contests = [{"platform": "X", "name": "Contest 1", "start_time": "2026-01-01 00:00:00", "duration": "1小时0分钟", "url": "https://example.com"}]
            result = self.fetcher.save_contests(contests)
            self.assertTrue(result)
            data = json.loads(tmp_file.read_text(encoding="utf-8"))
            self.assertEqual(data["contests"], contests)
            self.assertIn("last_updated", data)

    def _contest(self, **overrides):
        contest = {
            "platform": "Codeforces",
            "name": "Contest 1",
            "start_time": "2026-01-01 20:00:00",
            "duration": "2小时0分钟",
            "url": "https://example.com/1",
        }
        contest.update(overrides)
        return contest

    def test_clean_contests_filters_and_dedupes(self):
        contests = [
            self._contest(name="Valid 1", url="https://example.com/1"),
            self._contest(name="Duplicate", url="https://example.com/1"),
            self._contest(platform="LeetCode", name="Same URL other platform", url="https://example.com/1"),
            {"platform": "Codeforces", "name": "Missing duration", "start_time": "2026-01-01 20:00:00", "url": "https://example.com/2"},
            self._contest(name="Bad time", start_time="not-a-date", url="https://example.com/3"),
            self._contest(name="Bad url", url="javascript:alert(1)"),
            self._contest(platform="Unknown", name="Unknown platform", url="https://example.com/4"),
            "not a dict",
        ]
        result = self.fetcher.clean_contests(contests)
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["name"], "Valid 1")
        self.assertEqual(result[1]["platform"], "LeetCode")
        self.assertEqual(result[1]["name"], "Same URL other platform")

    def test_clean_contests_trims_values(self):
        contest = self._contest(
            platform=" Codeforces ",
            name="  Trimmed Name  ",
            start_time=" 2026-01-01 20:00:00 ",
            duration=" 2小时0分钟 ",
            url=" https://example.com/trim ",
        )
        result = self.fetcher.clean_contests([contest])
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["platform"], "Codeforces")
        self.assertEqual(result[0]["name"], "Trimmed Name")
        self.assertEqual(result[0]["start_time"], "2026-01-01 20:00:00")
        self.assertEqual(result[0]["duration"], "2小时0分钟")
        self.assertEqual(result[0]["url"], "https://example.com/trim")

    def test_merge_with_existing_keeps_future_for_missing_platform(self):
        now = datetime.datetime.now(self.fetcher.timezone)
        future = (now + datetime.timedelta(days=1)).strftime("%Y-%m-%d %H:%M:%S")
        past = (now - datetime.timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S")
        fresh = [
            self._contest(platform="LeetCode", name="Fresh LeetCode", start_time=future, url="https://leetcode.com/contest/fresh"),
        ]
        existing = [
            self._contest(platform="Codeforces", name="Cached Future", start_time=future, url="https://codeforces.com/contest/future"),
            self._contest(platform="Codeforces", name="Cached Past", start_time=past, url="https://codeforces.com/contest/past"),
            self._contest(platform="LeetCode", name="Old LeetCode", start_time=future, url="https://leetcode.com/contest/old"),
        ]
        result = self.fetcher.merge_with_existing(fresh, existing)
        names = [c["name"] for c in result]
        self.assertEqual(names[0], "Fresh LeetCode")
        self.assertIn("Cached Future", names)
        self.assertNotIn("Cached Past", names)
        self.assertNotIn("Old LeetCode", names)

    def test_load_existing_contests_handles_bad_file(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_file = Path(tmpdir) / "contests.json"
            tmp_file.write_text("{bad json", encoding="utf-8")
            self.fetcher.output_file = str(tmp_file)
            self.assertEqual(self.fetcher._load_existing_contests(), [])

    def test_run_empty_fetch_keeps_file(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_file = Path(tmpdir) / "contests.json"
            health_file = Path(tmpdir) / "health.json"
            old_content = '{"last_updated": "2026-01-01 00:00:00", "contests": [{"platform": "Codeforces", "name": "Old", "start_time": "2099-01-01 20:00:00", "duration": "2小时0分钟", "url": "https://example.com/old"}]}'
            tmp_file.write_text(old_content, encoding="utf-8")
            self.fetcher.output_file = str(tmp_file)
            with patch.object(self.fetcher, "fetch_all_contests", return_value=[]):
                result = self.fetcher.run(health_file=str(health_file))
            self.assertEqual(result, [])
            self.assertEqual(tmp_file.read_text(encoding="utf-8"), old_content)
            data = json.loads(health_file.read_text(encoding="utf-8"))
            self.assertIn("generated_at", data)

    def test_save_health_unchanged_skips(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            health_file = Path(tmpdir) / "health.json"
            self.fetcher.save_health(health=[{"platform": "Codeforces", "status": "ok", "contest_count": 1, "checked_at": "2026-01-01 00:00:00"}], health_file=str(health_file))
            before = health_file.read_bytes()
            self.assertFalse(self.fetcher.save_health(health=[{"platform": "Codeforces", "status": "ok", "contest_count": 1, "checked_at": "2026-01-01 00:00:00"}], health_file=str(health_file)))
            self.assertEqual(before, health_file.read_bytes())

    def test_fetch_all_records_health(self):
        with patch.object(self.fetcher, "fetch_codeforces_contests", return_value=[{"platform": "Codeforces", "name": "A", "start_time": "2099-01-01 20:00:00", "duration": "2小时0分钟", "url": "https://example.com/a"}]):
            with patch.object(self.fetcher, "fetch_leetcode_contests", return_value=[]):
                with patch.object(self.fetcher, "fetch_nowcoder_contests", return_value=[]):
                    with patch.object(self.fetcher, "fetch_luogu_contests", return_value=[]):
                        with patch.object(self.fetcher, "fetch_atcoder_contests", return_value=[]):
                            contests = self.fetcher.fetch_all_contests()
        self.assertEqual(len(contests), 1)
        statuses = {item["platform"]: item["status"] for item in self.fetcher.last_health}
        self.assertEqual(statuses.get("Codeforces"), "ok")
        self.assertEqual(statuses.get("LeetCode"), "empty")

    def test_fetch_all_failed_platform_records_error_category(self):
        def boom():
            raise requests.exceptions.Timeout("timed out")

        with patch.object(self.fetcher, "fetch_codeforces_contests", side_effect=boom):
            with patch.object(self.fetcher, "fetch_leetcode_contests", return_value=[]):
                with patch.object(self.fetcher, "fetch_nowcoder_contests", return_value=[]):
                    with patch.object(self.fetcher, "fetch_luogu_contests", return_value=[]):
                        with patch.object(self.fetcher, "fetch_atcoder_contests", return_value=[]):
                            self.fetcher.fetch_all_contests()
        entry = next(item for item in self.fetcher.last_health if item["platform"] == "Codeforces")
        self.assertEqual(entry["status"], "failed")
        self.assertEqual(entry["error"], "timeout")

    def test_categorize_error_maps_known_exceptions(self):
        self.assertEqual(categorize_error(requests.exceptions.Timeout("t")), "timeout")
        self.assertEqual(categorize_error(requests.exceptions.HTTPError("500")), "http_error")
        self.assertEqual(categorize_error(json.JSONDecodeError("e", "doc", 0)), "parse_error")
        self.assertEqual(categorize_error(RuntimeError("boom")), "network_error")

    def test_run_marks_cached_platforms(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_file = Path(tmpdir) / "contests.json"
            health_file = Path(tmpdir) / "health.json"
            old_content = '{"last_updated": "2026-01-01 00:00:00", "contests": [{"platform": "luogu", "name": "Old", "start_time": "2099-01-01 20:00:00", "duration": "2小时0分钟", "url": "https://example.com/old"}]}'
            tmp_file.write_text(old_content, encoding="utf-8")
            self.fetcher.output_file = str(tmp_file)
            with patch.object(self.fetcher, "fetch_all_contests", return_value=[]):
                self.fetcher.run(health_file=str(health_file))
            data = json.loads(health_file.read_text(encoding="utf-8"))
            statuses = {item["platform"]: item["status"] for item in data["platforms"]}
            self.assertEqual(statuses.get("luogu"), "cached")


if __name__ == "__main__":
    unittest.main()
