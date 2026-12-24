"""Fetch HLTV team pages and coach profiles for the expanded database.

Teams are discovered from every player's team history, then coaches from those
team pages and from player coach-profile links. Existing cache files are reused
unless HLTV_EXTRA_REFRESH=1. This is the slow, resumable part of update.ps1.
"""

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
from lxml import html as LH

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
TEAM_DIR = CACHE / "hltv_teams"
COACH_DIR = CACHE / "hltv_coaches"
TEAM_DIR.mkdir(parents=True, exist_ok=True)
COACH_DIR.mkdir(parents=True, exist_ok=True)
SESSION = json.loads((CACHE / "hltv_session.json").read_text(encoding="utf-8"))
UA = SESSION["userAgent"]
COOKIE = "; ".join(f"{c['name']}={c['value']}" for c in SESSION["cookies"])
HEADERS = {
    "User-Agent": UA,
    "Cookie": COOKIE,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Accept-Encoding": "gzip, deflate",
}
TEAM_WORKERS = int(os.environ.get("TEAM_WORKERS", "2"))
COACH_WORKERS = int(os.environ.get("COACH_WORKERS", "2"))
EXPANSION_ROUNDS = int(os.environ.get("EXPANSION_ROUNDS", "1"))
MIN_INTERVAL = float(os.environ.get("MIN_INTERVAL", "1.2"))
REFRESH = os.environ.get("HLTV_EXTRA_REFRESH", "0") == "1"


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


LIMITER = RateLimiter(MIN_INTERVAL)
CHALLENGE_FLAG = threading.Event()


def txt(node):
    return " ".join(node.text_content().split())


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def open_with_retry(url):
    last_error = None
    for attempt in range(5):
        LIMITER.wait()
        req = urllib.request.Request(url, headers=HEADERS)
        try:
            return urllib.request.urlopen(req, timeout=60)
        except urllib.error.HTTPError as exc:
            last_error = exc
            if exc.code == 429:
                retry_after = exc.headers.get("Retry-After") if exc.headers else None
                try:
                    delay = float(retry_after) if retry_after else 10 + attempt * 10
                except ValueError:
                    delay = 10 + attempt * 10
                delay = min(delay, 90)
                time.sleep(delay)
                continue
            if exc.code in (500, 502, 503, 504):
                time.sleep(5 + attempt * 5)
                continue
            if attempt == 4:
                raise
            time.sleep(3 + attempt * 3)
        except Exception as exc:
            last_error = exc
            if attempt == 4:
                raise
            time.sleep(3 + attempt * 3)
    if last_error:
        raise last_error
    return None


def read_response(resp, limit=None):
    raw = bytearray()
    if limit:
        dec = None
        if "gzip" in (resp.headers.get("Content-Encoding", "") or ""):
            dec = zlib.decompressobj(16 + zlib.MAX_WBITS)
        elif "deflate" in (resp.headers.get("Content-Encoding", "") or ""):
            dec = zlib.decompressobj()
        out = bytearray()
        while len(out) < limit:
            chunk = resp.read(2048)
            if not chunk:
                break
            if dec is not None:
                out += dec.decompress(chunk)
            else:
                out += chunk
        return out.decode("utf-8", "replace"), len(out) < limit
    raw += resp.read()
    enc = resp.headers.get("Content-Encoding", "") or ""
    if "gzip" in enc:
        raw = gzip.decompress(bytes(raw))
    elif "deflate" in enc:
        raw = zlib.decompress(bytes(raw))
    return bytes(raw).decode("utf-8", "replace"), True


def fetch_text(url, prefix_limit=None):
    for attempt in range(4):
        resp = open_with_retry(url)
        with resp:
            final_url = resp.geturl()
            text, hit_eof = read_response(resp, limit=prefix_limit)
        if "Just a moment" in text[:2500] or "请稍候" in text[:2500] or "cf-chl" in text[:2500] or len(text) < 20000:
            CHALLENGE_FLAG.set()
            raise RuntimeError("challenge")
        return text, hit_eof
    raise RuntimeError("prefix fetch did not stabilize")


def fetch_full(url):
    resp = open_with_retry(url)
    with resp:
        text, _ = read_response(resp, limit=None)
    if "Just a moment" in text[:2500] or "请稍候" in text[:2500] or "cf-chl" in text[:2500] or len(text) < 20000:
        CHALLENGE_FLAG.set()
        raise RuntimeError("challenge")
    return text, True


def parse_team_page(text, team_id, fallback_name):
    doc = LH.fromstring(text)
    h1 = txt(doc.xpath("//h1")[0]) if doc.xpath("//h1") else fallback_name
    country_nodes = doc.xpath('//div[contains(@class,"team-country")]')
    country = txt(country_nodes[0]) if country_nodes else ""
    code = ""
    for img in doc.xpath('//div[contains(@class,"team-country")]//img'):
        m = re.search(r"flags/30x20/([A-Za-z0-9]{2,4})\.gif", img.get("src", ""))
        if m:
            code = m.group(1).upper()
            break
    coach = None
    for a in doc.xpath('//a[contains(@href,"/coach/")]'):
        m = re.search(r"/coach/(\d+)/([^/?#]+)", a.get("href", ""))
        if m:
            coach = {"id": m.group(1), "slug": m.group(2), "name": txt(a)}
            break
    return {
        "id": str(team_id),
        "name": h1 or fallback_name,
        "country": country or "Unknown",
        "countryCode": code,
        "currentCoach": coach,
        "fetchedAt": now_iso(),
    }


def parse_events_table(doc, box_id="majorAchievement"):
    events = []
    for tr in doc.xpath(f'//div[@id="{box_id}"]//tr'):
        cells = [txt(td) for td in tr.xpath("./td|./th")]
        if not cells or cells[0] == "Placement":
            continue
        links = tr.xpath('.//a[contains(@href,"/events/")]')
        if not links:
            continue
        anchor = links[0]
        m = re.search(r"/events/(\d+)", anchor.get("href", ""))
        event_name = txt(anchor)
        year_match = re.search(r"(20\d{2})", event_name)
        team_links = tr.xpath('.//a[contains(@href,"/team/")]')
        team_name = cells[1] if len(cells) > 1 else ""
        team_id = None
        if team_links:
            tm = re.search(r"/team/(\d+)/", team_links[0].get("href", ""))
            team_id = tm.group(1) if tm else None
            team_name = txt(team_links[0])
        events.append({
            "placement": cells[0],
            "team": team_name,
            "teamId": team_id,
            "event": event_name,
            "eventId": m.group(1) if m else None,
            "year": int(year_match.group(1)) if year_match else None,
        })
    return events


def parse_teams_box(doc, box_id="teamsBox"):
    teams = []
    for table in doc.xpath(f'//div[@id="{box_id}"]//table'):
        rows = table.xpath(".//tr")
        if not rows:
            continue
        header = [txt(td) for td in rows[0].xpath("./td|./th")]
        if not any("Time period" in item for item in header):
            continue
        for tr in rows[1:]:
            cells = [txt(td) for td in tr.xpath("./td|./th")]
            links = tr.xpath('.//a[contains(@href,"/team/")]')
            if not links:
                continue
            m = re.search(r"/team/(\d+)/", links[0].get("href", ""))
            teams.append({
                "id": m.group(1) if m else None,
                "name": txt(links[0]),
                "period": cells[0] if cells else "",
            })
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


def parse_coach_page(text, coach_id):
    doc = LH.fromstring(text)
    nickname = txt(doc.xpath("//h1")[0]) if doc.xpath("//h1") else ""
    real_name = txt(doc.xpath('//div[contains(@class,"playerRealname")]')[0]) if doc.xpath('//div[contains(@class,"playerRealname")]') else ""
    flags = doc.xpath('//div[contains(@class,"player-summary-stat-box-left-flag")]//img')
    if not flags:
        flags = doc.xpath('//div[contains(@class,"playerProfile")]//img[contains(@src,"/flags/")]')
    country = flags[0].get("title") if flags else ""
    country_code = ""
    if flags:
        fm = re.search(r"flags/30x20/([A-Za-z0-9]{2,4})\.gif", flags[0].get("src", ""))
        if fm:
            country_code = fm.group(1).upper()
    photo = ""
    for img in doc.xpath('//img[starts-with(@alt,"Image of Counter-Strike coach") or starts-with(@alt,"Image of Counter-Strike player")]'):
        src = img.get("src", "")
        if src and "player_silhouette" not in src:
            photo = src
            break
    age = None
    info = doc.xpath('//div[contains(@class,"playerInfo")]')
    if info:
        m = re.search(r"Age(\d+)\s*years", txt(info[0]))
        if m:
            age = int(m.group(1))
    team_nodes = doc.xpath('//div[contains(@class,"playerTeam")]')
    current_team = None
    if team_nodes:
        links = team_nodes[0].xpath('.//a[contains(@href,"/team/")]')
        if links:
            tm = re.search(r"/team/(\d+)/", links[0].get("href", ""))
            current_team = {"id": tm.group(1) if tm else None, "name": txt(links[0])}
    player_profile = None
    for a in doc.xpath(f'//a[contains(@href,"/player/{coach_id}/")]'):
        href = a.get("href", "")
        player_profile = {"id": str(coach_id), "url": "https://www.hltv.org" + href}
        break
    teams = parse_teams_box(doc, "teamsBox")
    majors = parse_events_table(doc, "majorAchievement")
    major_wins = [m for m in majors if str(m["placement"]).lower() in {"1st", "winner"}]
    return {
        "id": str(coach_id),
        "nickname": nickname,
        "realName": real_name,
        "country": country,
        "countryCode": country_code,
        "photo": photo,
        "age": age,
        "currentTeam": current_team,
        "teamsCoached": teams,
        "majorAppearances": majors,
        "majorWins": major_wins,
        "playerProfile": player_profile,
        "fetchedAt": now_iso(),
    }


def fetch_teams(team_map):
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=TEAM_WORKERS) as ex:
        futures = {ex.submit(team_work, tid, name): tid for tid, name in team_map.items()}
        for i, fut in enumerate(concurrent.futures.as_completed(futures), 1):
            results.append(fut.result())
            if i % 20 == 0 or i == len(futures):
                print(f"teams {i}/{len(futures)}", flush=True)
    return results


def team_work(team_id, fallback_name):
    if CHALLENGE_FLAG.is_set():
        return team_id, "error", "challenge"
    out = TEAM_DIR / f"{team_id}.json"
    if out.exists() and not REFRESH:
        try:
            old = json.loads(out.read_text(encoding="utf-8"))
            if old.get("name"):
                return team_id, "cached", None
        except Exception:
            pass
    try:
        final_url = f"https://www.hltv.org/team/{team_id}/x"
        text, hit_eof = fetch_text(final_url, prefix_limit=110000)
        if not hit_eof and "team-country" not in text:
            text, _ = fetch_full(final_url)
        data = parse_team_page(text, team_id, fallback_name)
        data["finalUrl"] = final_url
        out.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        return team_id, "ok", None
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            data = {"id": str(team_id), "name": fallback_name, "country": "Unknown", "countryCode": "", "currentCoach": None, "fetchedAt": now_iso(), "status": "missing"}
            out.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            return team_id, "missing", None
        return team_id, "error", repr(exc)
    except Exception as exc:
        return team_id, "error", repr(exc)


def fetch_coaches(coach_map):
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=COACH_WORKERS) as ex:
        futures = {ex.submit(coach_work, cid): cid for cid in coach_map}
        for i, fut in enumerate(concurrent.futures.as_completed(futures), 1):
            results.append(fut.result())
            if i % 15 == 0 or i == len(futures):
                print(f"coaches {i}/{len(futures)}", flush=True)
    return results


def coach_work(coach_id):
    if CHALLENGE_FLAG.is_set():
        return coach_id, "error", "challenge"
    out = COACH_DIR / f"{coach_id}.json"
    if out.exists() and not REFRESH:
        try:
            old = json.loads(out.read_text(encoding="utf-8"))
            if old.get("nickname"):
                return coach_id, "cached", None
        except Exception:
            pass
    try:
        url = f"https://www.hltv.org/coach/{coach_id}/x"
        text, _ = fetch_full(url)
        data = parse_coach_page(text, coach_id)
        data["hltvUrl"] = url
        out.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        return coach_id, "ok", None
    except urllib.error.HTTPError as exc:
        return coach_id, "error", repr(exc)
    except Exception as exc:
        return coach_id, "error", repr(exc)


def load_players():
    players = []
    for p in (CACHE / "hltv_players").glob("*.json"):
        players.append(json.loads(p.read_text(encoding="utf-8")))
    return players


def main():
    players = load_players()
    team_map = {}
    for p in players:
        for t in p.get("teams", []):
            if t.get("id"):
                team_map.setdefault(t["id"], t["name"])
        if p.get("currentTeam") and p["currentTeam"].get("id"):
            team_map.setdefault(p["currentTeam"]["id"], p["currentTeam"]["name"])
    print("initial teams from players", len(team_map), flush=True)
    initial_results = fetch_teams(team_map)
    print("teams errors", sum(1 for _, s, _ in initial_results if s == "error"), flush=True)
    if CHALLENGE_FLAG.is_set():
        print("HLTV verification expired while fetching teams.", file=sys.stderr)
        return 2

    coach_map = {}
    for p in players:
        if p.get("coachProfile") and p["coachProfile"].get("id"):
            coach_map[p["coachProfile"]["id"]] = p["coachProfile"].get("slug", "")
    for path in TEAM_DIR.glob("*.json"):
        t = json.loads(path.read_text(encoding="utf-8"))
        c = t.get("currentCoach")
        if c and c.get("id"):
            coach_map[c["id"]] = c.get("slug", "")
    print("initial coaches", len(coach_map), flush=True)
    coach_results = fetch_coaches(coach_map)
    print("coach errors", sum(1 for _, s, _ in coach_results if s == "error"), flush=True)
    if CHALLENGE_FLAG.is_set():
        print("HLTV verification expired while fetching coaches.", file=sys.stderr)
        return 2

    for round_number in range(EXPANSION_ROUNDS):
        existing_teams = {p.stem for p in TEAM_DIR.glob("*.json")}
        new_team_map = {}
        for path in COACH_DIR.glob("*.json"):
            c = json.loads(path.read_text(encoding="utf-8"))
            for t in c.get("teamsCoached", []):
                if t.get("id") and t["id"] not in existing_teams:
                    new_team_map.setdefault(t["id"], t["name"])
            if c.get("currentTeam") and c["currentTeam"].get("id") and c["currentTeam"]["id"] not in existing_teams:
                new_team_map.setdefault(c["currentTeam"]["id"], c["currentTeam"]["name"])
        if not new_team_map:
            print("no new teams", flush=True)
            break
        print(f"expansion round {round_number + 1}: teams {len(new_team_map)}", flush=True)
        results = fetch_teams(new_team_map)
        print("team errors", sum(1 for _, s, _ in results if s == "error"), flush=True)
        if CHALLENGE_FLAG.is_set():
            print("HLTV verification expired during team expansion.", file=sys.stderr)
            return 2
        existing_coaches = {p.stem for p in COACH_DIR.glob("*.json")}
        new_coach_map = {}
        for path in TEAM_DIR.glob("*.json"):
            t = json.loads(path.read_text(encoding="utf-8"))
            c = t.get("currentCoach")
            if c and c.get("id") and c["id"] not in existing_coaches:
                new_coach_map[c["id"]] = c.get("slug", "")
        if new_coach_map:
            print(f"expansion round {round_number + 1}: coaches {len(new_coach_map)}", flush=True)
            results = fetch_coaches(new_coach_map)
            print("coach errors", sum(1 for _, s, _ in results if s == "error"), flush=True)
            if CHALLENGE_FLAG.is_set():
                print("HLTV verification expired during coach expansion.", file=sys.stderr)
                return 2
    print("team files", len(list(TEAM_DIR.glob("*.json"))), "coach files", len(list(COACH_DIR.glob("*.json"))), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
