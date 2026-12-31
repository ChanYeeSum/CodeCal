import requests
import json
import datetime
import os
from pathlib import Path
from bs4 import BeautifulSoup
import pytz
import re
import urllib.parse

REQUEST_TIMEOUT = 15
KNOWN_PLATFORMS = ("Codeforces", "LeetCode", "NowCoder", "luogu", "AtCoder")
REQUIRED_CONTEST_FIELDS = ("platform", "name", "start_time", "duration", "url")


def categorize_error(exc):
    """Map an exception to a short, detail-free category for health snapshots."""
    if isinstance(exc, requests.exceptions.Timeout):
        return "timeout"
    if isinstance(exc, requests.exceptions.HTTPError):
        return "http_error"
    if isinstance(exc, (json.JSONDecodeError, ValueError, KeyError, TypeError)):
        return "parse_error"
    return "network_error"


class ContestFetcher:
    def __init__(self):
        self.output_file = str(Path(__file__).resolve().parent / "contests.json")
        self.timezone = pytz.timezone('Asia/Shanghai')
        self.health_file = str(Path(__file__).resolve().parent / "feeds" / "health.json")
        self._platform_error = None
        self.last_health = []

    def _fail(self, category):
        """Record a detail-free failure category and return [] for the caller."""
        self._platform_error = category
        return []

    def _safe_fetch(self, name, func):
        try:
            return func()
        except Exception as e:
            print(f"Error fetching {name} contests: {e}")
            return []


    def fetch_codeforces_contests(self):
        """
        获取Codeforces比赛信息
        """
        print("Fetching Codeforces contests...")
        url = "https://codeforces.com/api/contest.list"
        try:
            response = requests.get(url, timeout=REQUEST_TIMEOUT)
        except Exception as e:
            print(f"Error fetching Codeforces contests: {e}")
            return self._fail(categorize_error(e))
        
        if response.status_code != 200:
            print(f"Error fetching Codeforces contests: {response.status_code}")
            return self._fail("http_error")
        
        data = response.json()
        if data.get('status') != 'OK':
            print(f"Error in Codeforces API response: {data.get('comment', 'Unknown error')}")
            return self._fail("api_error")
        
        contests = data.get('result', [])
        
        # 获取前15天到现在一个月后的时间
        now = datetime.datetime.now() - datetime.timedelta(days = 15)
        one_month_later = now + datetime.timedelta(days=30)
        now_timestamp = int(now.timestamp())
        one_month_later_timestamp = int(one_month_later.timestamp())
        
        # 过滤未来一个月的比赛
        future_contests = []
        for contest in contests:
            # 只获取未来的比赛（包括正在进行的）
            if contest['phase'] == 'BEFORE' or contest['phase'] == 'CODING':
                start_time = contest['startTimeSeconds']
                if start_time >= now_timestamp and start_time <= one_month_later_timestamp:
                    contest_time = datetime.datetime.fromtimestamp(contest['startTimeSeconds'], self.timezone)
                    utc_time = contest_time.astimezone(pytz.UTC)
                    future_contests.append({
                        'platform': 'Codeforces',
                        'name': contest['name'],
                        'start_time': utc_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                        'duration': f"{contest['durationSeconds'] // 3600}小时{(contest['durationSeconds'] % 3600) // 60}分钟",
                        'url': f"https://codeforces.com/contest/{contest['id']}"
                    })
        
        print(f"Found {len(future_contests)} future Codeforces contests")
        return future_contests
    
    def fetch_leetcode_contests(self):
        """
        获取LeetCode比赛信息
        """
        print("Fetching LeetCode contests...")
        url = "https://leetcode.com/graphql"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Content-Type': 'application/json',
            'Referer': 'https://leetcode.com/contest/'
        }
        
        # GraphQL查询获取比赛信息
        query = '''
        {
          allContests {
            title
            titleSlug
            startTime
            duration
            description
          }
        }
        '''
        
        try:
            response = requests.post(url, json={'query': query}, headers=headers, timeout=REQUEST_TIMEOUT)
            response.raise_for_status()
            
            data = response.json()
            contests = data.get('data', {}).get('allContests', [])
            
            # 获取前15天到现在一个月后的时间
            now = datetime.datetime.now() - datetime.timedelta(days = 15)
            one_month_later = now + datetime.timedelta(days=30)
            now_timestamp = int(now.timestamp())
            one_month_later_timestamp = int(one_month_later.timestamp())
            
            future_contests = []
            
            for contest in contests:
                start_timestamp = contest.get('startTime')
                if start_timestamp and int(start_timestamp) >= now_timestamp and int(start_timestamp) <= one_month_later_timestamp:
                    contest_time = datetime.datetime.fromtimestamp(int(start_timestamp), self.timezone)
                    utc_time = contest_time.astimezone(pytz.UTC)
                    # LeetCode的duration字段是以分钟为单位的
                    duration_mins = int(contest.get('duration', 90))  # 默认90分钟
                    
                    # LeetCode比赛通常是1.5小时，如果API返回的值不合理，使用默认值
                    if duration_mins > 180:  # 如果超过3小时，可能是单位错误
                        duration_mins = 90  # 默认使用90分钟
                    
                    future_contests.append({
                        'platform': 'LeetCode',
                        'name': contest.get('title', 'Unknown Contest'),
                        'start_time': utc_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                        'duration': f"{duration_mins // 60}小时{duration_mins % 60}分钟",
                        'url': f"https://leetcode.com/contest/{contest.get('titleSlug', '')}"
                    })
            
            print(f"Found {len(future_contests)} future LeetCode contests")
            return future_contests
            
        except Exception as e:
            print(f"Error fetching LeetCode contests: {e}")
            # 如果GraphQL API失败，尝试备用方法
            return self._fetch_leetcode_contests_backup()
    def _fetch_leetcode_contests_backup(self):
        """
        备用方法获取LeetCode比赛信息
        """
        print("Trying backup method for LeetCode contests...")
        url = "https://leetcode.com/contest/"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
        
        try:
            response = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
            response.raise_for_status()
            
            soup = BeautifulSoup(response.text, 'html.parser')
            contest_cards = soup.select('.contest-card')
            
            # 获取前15天到现在一个月后的时间
            now = datetime.datetime.now() - datetime.timedelta(days = 15)
            one_month_later = now + datetime.timedelta(days=30)
            
            future_contests = []
            
            for card in contest_cards:
                try:
                    title_elem = card.select_one('.card-title')
                    if not title_elem:
                        continue
                    
                    title = title_elem.text.strip()
                    
                    # 获取比赛时间信息
                    time_elem = card.select_one('.contest-time')
                    if not time_elem:
                        continue
                    
                    time_text = time_elem.text.strip()
                    
                    # 尝试解析时间
                    try:
                        # LeetCode时间格式可能会变，这里做一个简单处理
                        # 假设格式为 "Oct 21, 2023 22:30"
                        date_parts = time_text.split(',')
                        if len(date_parts) >= 2:
                            date_str = date_parts[0].strip() + ',' + date_parts[1].strip()
                            contest_time = datetime.datetime.strptime(date_str, "%b %d, %Y")
                            
                            # 如果比赛时间在未来一个月内
                            if contest_time >= now and contest_time <= one_month_later:
                                # 获取比赛链接
                                link_elem = card.select_one('a')
                                url = f"https://leetcode.com{link_elem['href']}" if link_elem and 'href' in link_elem.attrs else "#"
                                
                                future_contests.append({
                                    'platform': 'LeetCode',
                                    'name': title,
                                    'start_time': contest_time.strftime('%Y-%m-%d %H:%M:%S'),
                                    'duration': '1小时30分钟',  # LeetCode比赛通常是1.5小时
                                    'url': url
                                })
                    except Exception as e:
                        print(f"Error parsing LeetCode contest time: {e}")
                        continue
                        
                except Exception as e:
                    print(f"Error processing LeetCode contest card: {e}")
                    continue
            
            print(f"Found {len(future_contests)} future LeetCode contests")
            return future_contests
            
        except Exception as e:
            print(f"Error fetching LeetCode contests with backup method: {e}")
            return self._fail(categorize_error(e))
    
    def fetch_nowcoder_contests(self):
        """
        获取牛客网比赛信息
        """
        print("Fetching nowcoder contests...")
        url = "https://ac.nowcoder.com/acm/calendar/contest"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Content-Type': 'application/json;charset=UTF-8',
            'Origin': 'https://ac.nowcoder.com',
            'Referer': 'https://ac.nowcoder.com/acm/contest/vip-index'
        }
        
        try:
            response = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
            response.raise_for_status()
            
            # 解析JSON响应
            calendar_data = response.json().get('data', [])
            
            # 获取现在到未来 90 天的时间范围
            now = datetime.datetime.now(self.timezone) - datetime.timedelta(days = 15)
            three_months_later = now + datetime.timedelta(days=90)
            
            future_contests = []
            
            # 遍历日历数据
            for contest in calendar_data:
                try:
                    start_time_str = contest.get('startTime')
                    end_time_str = contest.get('endTime')
                    
                    if not start_time_str or not end_time_str:
                        continue
                    
                    # 将时间戳转换为带时区的 datetime 对象
                    contest_time = datetime.datetime.fromtimestamp(int(start_time_str) / 1000, self.timezone)
                    end_time = datetime.datetime.fromtimestamp(int(end_time_str) / 1000, self.timezone)
                    utc_time = contest_time.astimezone(pytz.UTC)
                    
                    # 计算持续时间
                    duration_seconds = (end_time - contest_time).total_seconds()
                    hours = int(duration_seconds // 3600)
                    minutes = int((duration_seconds % 3600) // 60)
                    
                    # 如果比赛时间在未来 90 天内
                    if contest_time >= now and contest_time <= three_months_later:
                        future_contests.append({
                            'platform': 'NowCoder',
                            'name': contest.get('contestName', 'Unknown Contest'),
                            'start_time': utc_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                            'duration': f"{hours}小时{minutes}分钟",
                            'url': contest.get('link','https://ac.nowcoder.com/acm/contest/vip-index')
                        })
                except Exception as e:
                    print(f"Error processing nowcoder contest: {e}")
                    continue
            
            print(f"Found {len(future_contests)} future nowcoder contests")
            return future_contests
            
        except Exception as e:
            print(f"Error fetching nowcoder contests: {e}")
            return self._fail(categorize_error(e))
    
    def fetch_jisuanke_contests(self):
        """
        获取计蒜客比赛信息
        """
        print("Fetching Jisuanke contests...")
        url = "https://www.jisuanke.com/contest"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'Referer': 'https://www.jisuanke.com/'
        }
        
        try:
            response = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
            response.raise_for_status()
            
            soup = BeautifulSoup(response.text, 'html.parser')
            contest_items = soup.select('.contest-item')
            
            # 获取前15天到现在一个月后的时间
            now = datetime.datetime.now() - datetime.timedelta(days = 15)
            one_month_later = now + datetime.timedelta(days=30)
            
            future_contests = []
            
            for item in contest_items:
                try:
                    # 获取比赛名称
                    title_elem = item.select_one('.contest-name')
                    if not title_elem:
                        continue
                    
                    title = title_elem.text.strip()
                    
                    # 获取比赛时间信息
                    time_elem = item.select_one('.contest-time')
                    if not time_elem:
                        continue
                    
                    time_text = time_elem.text.strip()
                    
                    # 尝试解析时间，计蒜客时间格式可能为 "比赛时间：2023-10-21 19:00 - 2023-10-21 21:00"
                    try:
                        # 提取开始时间
                        start_time_match = re.search(r'(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})', time_text)
                        if not start_time_match:
                            continue
                            
                        start_time_str = start_time_match.group(1)
                        contest_time = datetime.datetime.strptime(start_time_str, "%Y-%m-%d %H:%M")
                        contest_time = self.timezone.localize(contest_time)
                        utc_time = contest_time.astimezone(pytz.UTC)
                        
                        # 提取结束时间以计算持续时间
                        end_time_match = re.search(r'-\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})', time_text)
                        if end_time_match:
                            end_time_str = end_time_match.group(1)
                            end_time = datetime.datetime.strptime(end_time_str, "%Y-%m-%d %H:%M")
                            end_time = self.timezone.localize(end_time)
                            duration_seconds = (end_time - contest_time).total_seconds()
                            hours = int(duration_seconds // 3600)
                            minutes = int((duration_seconds % 3600) // 60)
                            duration = f"{hours}小时{minutes}分钟"
                        else:
                            duration = "2小时0分钟"  # 默认2小时
                        
                        # 如果比赛时间在未来一个月内
                        if contest_time >= now and contest_time <= one_month_later:
                            # 获取比赛链接
                            link_elem = item.select_one('a')
                            url = f"https://www.jisuanke.com{link_elem['href']}" if link_elem and 'href' in link_elem.attrs else "https://www.jisuanke.com/contest"
                            
                            future_contests.append({
                                'platform': '计蒜客',
                                'name': title,
                                'start_time': utc_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                                'duration': duration,
                                'url': url
                            })
                    except Exception as e:
                        print(f"Error parsing Jisuanke contest time: {e}")
                        continue
                        
                except Exception as e:
                    print(f"Error processing Jisuanke contest item: {e}")
                    continue
            
            print(f"Found {len(future_contests)} future Jisuanke contests")
            return future_contests
            
        except Exception as e:
            print(f"Error fetching Jisuanke contests: {e}")
            return self._fail(categorize_error(e))
    
    def fetch_luogu_contests(self):
        """
        获取洛谷比赛信息
        """
        print("Fetching Luogu contests...")
        url = "https://www.luogu.com.cn/contest/list"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Cookie': '_uid=0',
            'Accept': 'text/html,application/xhtml+xml,application/xml'
        }
        
        try:
            response = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
            response.raise_for_status()
            
            # 洛谷新版页面使用 lentille-context 标签存储数据
            soup = BeautifulSoup(response.text, 'html.parser')
            script_tag = soup.find('script', id='lentille-context')
            
            if not script_tag:
                print("Could not find lentille-context in Luogu page")
                return self._fail("parse_error")
            
            try:
                json_data = json.loads(script_tag.string)
                contests = json_data.get('data', {}).get('contests', {}).get('result', [])
            except json.JSONDecodeError as e:
                print(f"Failed to parse Luogu contest JSON data: {e}")
                return self._fail("parse_error")
            
            # 获取前15天到现在一个月后的时间
            now = datetime.datetime.now() - datetime.timedelta(days = 15)
            one_month_later = now + datetime.timedelta(days=30)
            now_timestamp = int(now.timestamp())
            one_month_later_timestamp = int(one_month_later.timestamp())
            
            future_contests = []
            
            for contest in contests:
                try:
                    start_time = contest.get('startTime')
                    end_time = contest.get('endTime')
                    
                    if not start_time or not end_time:
                        continue
                        
                    # 洛谷的时间戳是秒级的
                    if start_time >= now_timestamp and start_time <= one_month_later_timestamp:
                        contest_time = datetime.datetime.fromtimestamp(start_time, self.timezone)
                        utc_time = contest_time.astimezone(pytz.UTC)
                        duration_seconds = end_time - start_time
                        hours = duration_seconds // 3600
                        minutes = (duration_seconds % 3600) // 60
                        
                        future_contests.append({
                            'platform': 'luogu',
                            'name': contest.get('name', 'Unknown Contest'),
                            'start_time': utc_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                            'duration': f"{hours}小时{minutes}分钟",
                            'url': f"https://www.luogu.com.cn/contest/{contest.get('id')}"
                        })
                except Exception as e:
                    print(f"Error processing Luogu contest: {e}")
                    continue
            
            print(f"Found {len(future_contests)} future Luogu contests")
            return future_contests
            
        except Exception as e:
            print(f"Error fetching Luogu contests: {e}")
            return self._fail(categorize_error(e))
    def fetch_atcoder_contests(self):
        """
        获取AtCoder比赛信息
        """
        print("Fetching AtCoder contests...")
        url = "https://atcoder.jp/contests"
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
    
        try:
            response = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
            response.raise_for_status()
    
            soup = BeautifulSoup(response.text, 'html.parser')
            contest_table = soup.select_one('#contest-table-upcoming')
            if not contest_table:
                print("Could not find AtCoder contest table")
                return self._fail("parse_error")
    
            contests = contest_table.select('tbody > tr')
            future_contests = []
            now = datetime.datetime.now(self.timezone)
            one_month_later = now + datetime.timedelta(days=30)
    
            for contest in contests:
                try:
                    # 获取比赛时间
                    time_elem = contest.select_one('.text-center > a')
                    if not time_elem:
                        continue
                    
                    time_str = time_elem.text.strip()
                    # 将比赛时间转换为带时区的datetime对象
                    contest_time = datetime.datetime.strptime(time_str, "%Y-%m-%d %H:%M:%S%z").astimezone(self.timezone)
    
                    # 只获取未来一个月的比赛
                    if contest_time < now or contest_time > one_month_later:
                        continue
    
                    # 获取比赛名称和链接
                    title_elem = contest.select_one('td:nth-child(2) > a')
                    if not title_elem:
                        continue
    
                    title = title_elem.text.strip()
                    contest_url = f"https://atcoder.jp{title_elem['href']}"

                    # 获取比赛时长
                    duration_elem = contest.select_one('td:nth-child(3)')
                    if not duration_elem:
                        continue

                    duration_str = duration_elem.text.strip()
                    duration_parts = duration_str.split(':')
                    if len(duration_parts) != 2:
                        continue

                    hours = int(duration_parts[0])
                    minutes = int(duration_parts[1])
                    duration = f"{hours}小时{minutes}分钟"

                    utc_time = contest_time.astimezone(pytz.UTC)
                    future_contests.append({
                        'platform': 'AtCoder',
                        'name': title,
                        'start_time': utc_time.strftime('%Y-%m-%dT%H:%M:%SZ'),
                        'duration': duration,
                        'url': contest_url
                    })
    
                except Exception as e:
                    print(f"Error processing AtCoder contest: {e}")
                    continue
    
            print(f"Found {len(future_contests)} future AtCoder contests")
            return future_contests
    
        except Exception as e:
            print(f"Error fetching AtCoder contests: {e}")
            return self._fail(categorize_error(e))
    def _health_entry(self, platform, status, count, error=None):
        return {
            'platform': platform,
            'status': status,
            'contest_count': count,
            'checked_at': datetime.datetime.now(pytz.UTC).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'error': error,
        }

    def _ordered_health(self, health):
        order = {name: i for i, name in enumerate(KNOWN_PLATFORMS)}
        return sorted(health, key=lambda item: order.get(item.get('platform'), len(order)))

    def fetch_all_contests(self):
        """
        获取所有平台的比赛信息并合并；同时记录每平台健康快照到 self.last_health。
        """
        health = []

        def run_platform(key, func):
            self._platform_error = None
            try:
                result = func()
            except Exception as e:
                result = []
                if not self._platform_error:
                    self._platform_error = categorize_error(e)
            if self._platform_error:
                health.append(self._health_entry(key, 'failed', 0, self._platform_error))
            elif not result:
                health.append(self._health_entry(key, 'empty', 0))
            else:
                health.append(self._health_entry(key, 'ok', len(result)))
            return result

        codeforces_contests = run_platform('Codeforces', self.fetch_codeforces_contests)
        leetcode_contests = run_platform('LeetCode', self.fetch_leetcode_contests)
        nowcoder_contests = run_platform('NowCoder', self.fetch_nowcoder_contests)
        #jisuanke_contests = self.fetch_jisuanke_contests()
        luogu_contests = run_platform('luogu', self.fetch_luogu_contests)
        atcoder_contests = run_platform('AtCoder', self.fetch_atcoder_contests)
        
        all_contests = codeforces_contests + leetcode_contests + nowcoder_contests + luogu_contests + atcoder_contests
        
        all_contests = self.clean_contests(all_contests)

        # 按开始时间排序
        all_contests.sort(key=lambda x: x['start_time'], reverse=True)

        self.last_health = self._ordered_health(health)
        return all_contests

    def clean_contests(self, contests):
        source = contests or []
        cleaned = []
        seen = set()
        for contest in source:
            if not isinstance(contest, dict):
                continue
            if any(
                not isinstance(contest.get(field), str) or not contest.get(field).strip()
                for field in REQUIRED_CONTEST_FIELDS
            ):
                continue

            platform = contest["platform"].strip()
            if platform not in KNOWN_PLATFORMS:
                continue

            start_time = contest["start_time"].strip()
            try:
                datetime.datetime.strptime(start_time, "%Y-%m-%dT%H:%M:%SZ")
            except ValueError:
                continue

            url = contest["url"].strip()
            if not (url.startswith("http://") or url.startswith("https://")):
                continue

            key = (platform, url)
            if key in seen:
                continue
            seen.add(key)

            item = {
                **contest,
                "platform": platform,
                "name": contest["name"].strip(),
                "start_time": start_time,
                "duration": contest["duration"].strip(),
                "url": url,
            }
            cleaned.append(item)

        print(f"Cleaned contests: {len(cleaned)} kept from {len(source)}")
        return cleaned

    def _load_existing_contests(self):
        out_path = Path(self.output_file)
        try:
            data = json.loads(out_path.read_text(encoding="utf-8"))
            contests = data.get("contests", []) if isinstance(data, dict) else []
            return contests if isinstance(contests, list) else []
        except (OSError, json.JSONDecodeError, UnicodeDecodeError):
            return []

    def merge_with_existing(self, fresh, existing):
        fresh_cleaned = self.clean_contests(fresh)
        existing_cleaned = self.clean_contests(existing)
        fresh_platforms = {c["platform"] for c in fresh_cleaned}
        now_str = datetime.datetime.now(pytz.UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
        retained = [
            c for c in existing_cleaned
            if c["platform"] not in fresh_platforms and c["start_time"] >= now_str
        ]
        if retained:
            print(f"Keeping {len(retained)} cached contests for platforms without fresh data")
        return fresh_cleaned + retained
    
    def save_contests(self, contests):
        """
        保存比赛信息到JSON文件。空结果不覆盖现有文件；原子写入避免写坏。
        """
        if not contests:
            print("No contests fetched, keeping existing contests.json unchanged")
            return False

        out_path = Path(self.output_file)
        if out_path.exists():
            try:
                old = json.loads(out_path.read_text(encoding="utf-8"))
                if old.get("contests") == contests:
                    print("Contests unchanged, skip writing")
                    return False
            except (OSError, json.JSONDecodeError):
                pass

        out = {
            'last_updated': datetime.datetime.now(pytz.UTC).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'contests': contests
        }

        tmp_path = Path(self.output_file).with_suffix(".json.tmp")
        with open(tmp_path, 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, indent=2)
        os.replace(tmp_path, self.output_file)

        print(f"Saved {len(contests)} contests to {self.output_file}")
        return True
    
    def save_health(self, health=None, health_file=None):
        """原子写入健康快照到 feeds/health.json，内容未变化时跳过。"""
        health = health if health is not None else self.last_health
        path = Path(health_file) if health_file else Path(self.health_file)
        snapshot = {
            'generated_at': datetime.datetime.now(pytz.UTC).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'platforms': health or [],
        }
        try:
            if path.exists():
                old = json.loads(path.read_text(encoding='utf-8'))
                if old == snapshot:
                    print("Health unchanged, skip writing")
                    return False
        except (OSError, json.JSONDecodeError, UnicodeDecodeError):
            pass

        path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = path.with_suffix('.json.tmp')
        with open(tmp_path, 'w', encoding='utf-8') as f:
            json.dump(snapshot, f, ensure_ascii=False, indent=2)
        os.replace(tmp_path, path)

        print(f"Saved health snapshot ({len(snapshot['platforms'])} platforms) to {path}")
        return True

    def run(self, health_file=None):
        """
        运行获取器
        """
        fresh = self.fetch_all_contests()
        if not fresh:
            self.save_contests([])
            # 空抓取：仍保留的旧数据平台记为 cached
            existing = self._load_existing_contests()
            attempted = {item['platform'] for item in self.last_health}
            for platform in sorted({c['platform'] for c in existing} - attempted):
                count = sum(1 for c in existing if c['platform'] == platform)
                self.last_health.append(self._health_entry(platform, 'cached', count))
            self.last_health = self._ordered_health(self.last_health)
            self.save_health(health_file=health_file)
            return []
        existing = self._load_existing_contests()
        merged = self.merge_with_existing(fresh, existing)
        self.save_contests(merged)
        # 缓存平台（本次抓取为空但保留了旧数据的平台）补记 cached 状态
        attempted = {item['platform'] for item in self.last_health}
        for platform in sorted({c['platform'] for c in merged} - attempted):
            count = sum(1 for c in merged if c['platform'] == platform)
            self.last_health.append(self._health_entry(platform, 'cached', count))
        self.last_health = self._ordered_health(self.last_health)
        self.save_health(health_file=health_file)
        return merged


if __name__ == "__main__":
    fetcher = ContestFetcher()
    fetcher.run()