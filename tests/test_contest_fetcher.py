import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import json
import tempfile
import unittest
from unittest.mock import patch, MagicMock

import requests

from contest_fetcher import ContestFetcher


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


if __name__ == "__main__":
    unittest.main()
