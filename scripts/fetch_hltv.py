#!/usr/bin/env python3
"""
fetch_hltv.py
-------------
Fetch the HLTV Active / Retired player archive lists and every player profile.

Team pages, coach pages and portraits are fetched by the browser helper
`fetch_hltv_browser.mjs`; roles are merged later by `build_data.py`.

HLTV is protected by Cloudflare. Run `hltv_session.mjs` first to obtain a
browser cookie session (`.cache/hltv_session.json`).

Requirements:
    pip install lxml

Exit codes:
    0  success
    2  Cloudflare session expired / challenge page encountered
    1  other failure
"""
from __future__ import annotations

import argparse
import concurrent.futures
import gzip
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
import zlib
from datetime import datetime, timezone
from pathlib import Path

try:
    from lxml import html as LH
except ImportError as exc:  # pragma: no cover
    raise SystemExit("Missing dependency: lxml. Install it with: python -m pip install lxml") from exc

PROJECT = Path(__file__).resolve().parent.parent


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def txt(node):
    return " ".join(node.text_content().split())


class ChallengeError(RuntimeError):
    pass


class RateLimiter:
    def __init__(self, interval):
        self.interval = interval
        self.next_time = 0.0
        self.lock = threading.Lock()

    def wait(self):
        with self.lock:
            now = time.monotonic()
            wait = max(0.0, self.next_time - now)
            self.next_time = max(now, self.next_time) + self.interval
        if wait > 0:
            time.sleep(wait)


class Client:
    def __init__(self, session_path, interval=0.9, timeout=60):
        self.session = json.loads(Path(session_path).read_text(encoding="utf-8"))
        self.user_agent = self.session.get("userAgent") or "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        cookie = "; ".join(f"{item['name']}={item['value']}" for item in self.session.get("cookies", []))
        self.headers = {
            "User-Agent": self.user_agent,
            "Cookie": cookie,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Accept-Encoding": "gzip, deflate",
        }
        self.limiter = RateLimiter(interval)
        self.timeout = timeout

    def get(self, url):
        last_error = None
        for attempt in range(6):
            self.limiter.wait()
            request = urllib.request.Request(url, headers=self.headers)
            try:
                with urllib.request.urlopen(request, timeout=self.timeout) as response:
                    raw = response.read()
                    encoding = response.headers.get("Content-Encoding", "") or ""
                    if "gzip" in encoding:
                        raw = gzip.decompress(raw)
                    elif "deflate" in encoding:
                        raw = zlib.decompress(raw)
                    text = raw.decode("utf-8", "replace")
                    final_url = response.geturl()
                if "Just a moment" in text[:2500] or "请稍候" in text[:2500] or "cf-chl" in text[:2500] or len(text) < 20000:
                    raise ChallengeError(f"HLTV returned a verification page for {url}")
                return final_url, text
            except ChallengeError:
                raise
            except urllib.error.HTTPError as exc:
                last_error = exc
                if exc.code == 404:
                    raise
                if exc.code == 429:
                    retry_after = exc.headers.get("Retry-After") if exc.headers else None
                    try:
                        delay = float(retry_after) if retry_after else 10 + attempt * 10
                    except ValueError:
                        delay = 10 + attempt * 10
                    time.sleep(min(delay, 90))
                elif exc.code in (500, 502, 503, 504):
                    time.sleep(5 + attempt * 5)
                else:
                    if attempt == 5:
                        raise
                    time.sleep(3 + attempt * 3)
            except Exception as exc:
                last_error = exc
                if attempt == 5:
                    raise
                time.sleep(3 + attempt * 3)
        if last_error:
            raise last_error
        raise RuntimeError(f"Could not fetch {url}")


def parse_archive_page(text):
    doc = LH.fromstring(text)
    players = {}
    for card in doc.xpath('//a[contains(@class,"players-archive-box") and contains(@href,"/player/")]'):
        match = re.search(r"/player/(\d+)/([^/?#]+)", card.get("href", ""))
        if not match:
            continue
        flags = card.xpath('.//img[contains(@src,"/flags/")]')
        country = (flags[0].get("title") if flags else "") or ""
        code = ""
        if flags:
            fm = re.search(r"flags/30x20/([A-Za-z0-9]{2,4})\.gif", flags[0].get("src", ""))
            code = fm.group(1).upper() if fm else ""
        players[match.group(1)] = {
            "id": match.group(1),
            "slug": match.group(2),
            "country": country,
            "countryCode": code,
        }
    next_link = None
    for anchor in doc.xpath('//a[contains(@href,"page=")]'):
        if "Next" in txt(anchor):
            next_link = "https://www.hltv.org" + anchor.get("href")
            break
    return players, next_link


def enumerate_archive(client, cache_dir, refresh=False, max_age_hours=12.0):
    output = cache_dir / "hltv_archive_players.json"
    if not refresh and output.exists() and (time.time() - output.stat().st_mtime) < max_age_hours * 3600:
        return json.loads(output.read_text(encoding="utf-8"))
    combined = {}
    for kind in ("active", "retired"):
        url = f"https://www.hltv.org/players/archive/{kind}"
        seen_for_kind = {}
        page = 0
        while url:
            page += 1
            _, text = client.get(url)
            players, next_link = parse_archive_page(text)
            print(f"archive {kind} page {page}: {len(players)} players", flush=True)
            for pid, data in players.items():
                if pid not in seen_for_kind:
                    data = {**data, "archive": kind}
                    seen_for_kind[pid] = data
            if not next_link or not players:
                break
            url = next_link
        for pid, data in seen_for_kind.items():
            if pid in combined and combined[pid]["archive"] == "active":
                continue
            combined[pid] = data
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(combined, ensure_ascii=False, indent=2), encoding="utf-8")
    return combined


def parse_teams_box(doc, box_id="teamsBox"):
    teams = []
    for table in doc.xpath(f'//div[@id="{box_id}"]//table'):
        rows = table.xpath(".//tr")
        if not rows:
            continue
        header = [txt(td) for td in rows[0].xpath("./td|./th")]
        if not any("Time period" in item for item in header):
            continue
        for row in rows[1:]:
            cells = [txt(td) for td in row.xpath("./td|./th")]
            links = row.xpath('.//a[contains(@href,"/team/")]')
            if not links:
                continue
            match = re.search(r"/team/(\d+)/", links[0].get("href", ""))
            teams.append({"id": match.group(1) if match else None, "name": txt(links[0]), "period": cells[0] if cells else ""})
        break
    merged = []
    by_id = {}
    for item in teams:
        key = item["id"] or item["name"]
        if key not in by_id:
            by_id[key] = {"id": item["id"], "name": item["name"], "periods": []}
            merged.append(by_id[key])
        if item["period"]:
            by_id[key]["periods"].append(item["period"])
    return merged


def parse_events_table(doc, box_id="majorAchievement"):
    events = []
    for row in doc.xpath(f'//div[@id="{box_id}"]//tr'):
        cells = [txt(cell) for cell in row.xpath("./td|./th")]
        if not cells or cells[0] == "Placement":
            continue
        event_links = row.xpath('.//a[contains(@href,"/events/")]')
        if not event_links:
            continue
        anchor = event_links[0]
        event_match = re.search(r"/events/(\d+)", anchor.get("href", ""))
        event_name = txt(anchor)
        year_match = re.search(r"(20\d{2})", event_name)
        team_links = row.xpath('.//a[contains(@href,"/team/")]')
        team_name = cells[1] if len(cells) > 1 else ""
        team_id = None
        if team_links:
            team_match = re.search(r"/team/(\d+)/", team_links[0].get("href", ""))
            team_id = team_match.group(1) if team_match else None
            team_name = txt(team_links[0])
        events.append({
            "placement": cells[0],
            "team": team_name,
            "teamId": team_id,
            "event": event_name,
            "eventId": event_match.group(1) if event_match else None,
            "year": int(year_match.group(1)) if year_match else None,
        })
    return events


def parse_player(text, entry):
    doc = LH.fromstring(text)
    archive = entry.get("archive") or ""
    nickname = txt(doc.xpath("//h1")[0]) if doc.xpath("//h1") else ""
    real_name = txt(doc.xpath('//div[contains(@class,"playerRealname")]')[0]) if doc.xpath('//div[contains(@class,"playerRealname")]') else ""

    flags = doc.xpath('//div[contains(@class,"player-summary-stat-box-left-flag")]//img')
    if not flags:
        flags = doc.xpath('//div[contains(@class,"playerProfile")]//img[contains(@src,"/flags/")]')
    country = flags[0].get("title") if flags else (entry.get("country") or "")
    country_code = entry.get("countryCode") or ""
    if flags:
        fm = re.search(r"flags/30x20/([A-Za-z0-9]{2,4})\.gif", flags[0].get("src", ""))
        if fm:
            country_code = fm.group(1).upper()

    photo = ""
    for image in doc.xpath('//img[starts-with(@alt,"Image of Counter-Strike player")]'):
        src = image.get("src", "")
        if src and "player_silhouette" not in src:
            photo = src
            break
    if not photo:
        for image in doc.xpath('//div[contains(@class,"playerProfile")]//img[contains(@src,"playerbodyshot")]'):
            src = image.get("src", "")
            if src and "player_silhouette" not in src:
                photo = src
                break

    age = None
    age_nodes = doc.xpath('//div[contains(@class,"playerAge")]')
    if age_nodes:
        match = re.search(r"(\d+)\s*years", txt(age_nodes[0]))
        if match:
            age = int(match.group(1))
    if age is None:
        profile_text = " ".join(txt(node) for node in doc.xpath('//div[contains(@class,"playerInfo")]'))
        match = re.search(r"Age(\d+)\s*years", profile_text)
        if match:
            age = int(match.group(1))

    retired_class = bool(doc.xpath('//div[contains(@class,"playerProfile") and contains(@class,"retired")]'))
    team_nodes = doc.xpath('//div[contains(@class,"playerTeam")]')
    team_text = txt(team_nodes[0]) if team_nodes else ""
    team_links = team_nodes[0].xpath('.//a[contains(@href,"/team/")]') if team_nodes else []
    current_team = None
    if team_links:
        current_team = {
            "id": re.search(r"/team/(\d+)/", team_links[0].get("href", "")).group(1),
            "name": txt(team_links[0]),
        }
    is_retired = archive == "retired" or retired_class or "Retired" in team_text
    retired_on = None
    match = re.search(r"Retired on\s*(\d{4}-\d{2}-\d{2})", team_text)
    if match:
        retired_on = match.group(1)
    bench = "(benched)" in team_text.lower()
    team_role = "coach" if "(coach)" in team_text.lower() else ("retired" if is_retired else ("benched" if bench else ("player" if current_team else "none")))
    if is_retired:
        status = "retired"
    elif archive == "active":
        status = "active" if current_team else "free_agent"
    else:
        status = "active" if current_team else "free_agent"
    if is_retired:
        current_team = None

    coach_profile = None
    for anchor in doc.xpath('//a[contains(@href,"/coach/")]'):
        match = re.search(r"/coach/(\d+)/([^/?#]+)", anchor.get("href", ""))
        if match:
            coach_profile = {"id": match.group(1), "slug": match.group(2), "url": "https://www.hltv.org" + anchor.get("href")}
            break

    top20 = []
    for anchor in doc.xpath('//div[contains(@class,"playerTop20")]//a[contains(@href,"/news/")]'):
        href = anchor.get("href", "")
        year_match = re.search(r"top-20-players-of-(\d{4})", href)
        rank_match = re.search(r"#(\d+)", txt(anchor))
        if year_match and rank_match:
            top20.append({"year": int(year_match.group(1)), "rank": int(rank_match.group(1)), "url": "https://www.hltv.org" + href})
    top20.sort(key=lambda item: item["year"])

    majors = parse_events_table(doc, "majorAchievement")
    major_mvps_all = []
    for row in doc.xpath('//div[@id="MVPs"]//tr'):
        links = row.xpath('.//a[contains(@href,"/events/")]')
        if not links:
            continue
        anchor = links[0]
        event_match = re.search(r"/events/(\d+)", anchor.get("href", ""))
        name = txt(anchor)
        year_match = re.search(r"(20\d{2})", name)
        major_mvps_all.append({
            "event": name,
            "eventId": event_match.group(1) if event_match else None,
            "year": int(year_match.group(1)) if year_match else None,
        })
    major_ids = {m["eventId"] for m in majors if m["eventId"]}
    major_titles = {m["event"] for m in majors}
    major_mvps = [m for m in major_mvps_all if (m["eventId"] and m["eventId"] in major_ids) or m["event"] in major_titles]
    seen_events = set()
    major_mvps = [m for m in major_mvps if not (m["event"] in seen_events or seen_events.add(m["event"]))]
    major_wins = [m for m in majors if str(m["placement"]).lower() in {"1st", "winner"}]

    return {
        "hltvId": str(entry["id"]),
        "nickname": nickname,
        "realName": real_name,
        "country": country,
        "countryCode": country_code,
        "photo": photo,
        "archive": archive,
        "status": status,
        "retiredOn": retired_on,
        "bench": bench if status == "active" else False,
        "teamRole": team_role,
        "age": age,
        "currentTeam": current_team if status == "active" else None,
        "coachProfile": coach_profile,
        "top20": top20,
        "majorAppearances": majors,
        "majorWins": major_wins,
        "majorMvps": major_mvps,
        "teams": parse_teams_box(doc, "teamsBox"),
        "fetchedAt": now_iso(),
    }


def main():
    parser = argparse.ArgumentParser(description="Fetch HLTV archive lists and player profiles.")
    parser.add_argument("--session", default=".cache/hltv_session.json")
    parser.add_argument("--cache", default=".cache")
    parser.add_argument("--max-age", type=float, default=12.0)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--workers", type=int, default=int(os.environ.get("PLAYER_WORKERS", "3")))
    parser.add_argument("--interval", type=float, default=0.9)
    args = parser.parse_args()

    cache = Path(args.cache)
    players_dir = cache / "hltv_players"
    players_dir.mkdir(parents=True, exist_ok=True)
    try:
        client = Client(args.session, interval=args.interval)
    except FileNotFoundError:
        print("Missing browser session file. Run hltv_session.mjs first.", file=sys.stderr)
        return 1

    try:
        archive = enumerate_archive(client, cache, refresh=args.refresh, max_age_hours=args.max_age)
        print(f"Players in HLTV archive: {len(archive)}", flush=True)

        def work(entry):
            pid = str(entry["id"])
            output = players_dir / f"{pid}.json"
            if output.exists() and not args.refresh and (time.time() - output.stat().st_mtime) < args.max_age * 3600:
                try:
                    old = json.loads(output.read_text(encoding="utf-8"))
                    if old.get("archive") == entry.get("archive"):
                        return pid, "cached", None
                except Exception:
                    pass
            try:
                final_url, text = client.get(f"https://www.hltv.org/player/{pid}/x")
                data = parse_player(text, entry)
                data["finalUrl"] = final_url
                output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                return pid, "ok", None
            except ChallengeError as exc:
                return pid, "challenge", str(exc)
            except Exception as exc:
                return pid, "error", repr(exc)

        results = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as executor:
            futures = [executor.submit(work, entry) for entry in archive.values()]
            for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
                results.append(future.result())
                if index % 25 == 0 or index == len(futures):
                    print(f"players {index}/{len(futures)}", flush=True)
        challenges = [(pid, err) for pid, status, err in results if status == "challenge"]
        errors = [(pid, err) for pid, status, err in results if status == "error"]
        if challenges:
            print(f"HLTV verification expired: {challenges[0][1]}", file=sys.stderr)
            return 2
        if errors:
            print(f"{len(errors)} player profiles failed; rerun to resume. First errors: {errors[:5]}", file=sys.stderr)
            return 1
        print(f"Done. {sum(1 for _, s, _ in results if s in ('ok', 'cached'))}/{len(archive)} profiles available.", flush=True)
        return 0
    except ChallengeError as exc:
        print(f"HLTV verification required: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:
        print(f"fetch_hltv.py failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
