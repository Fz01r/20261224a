#!/usr/bin/env python3
"""
fetch_hof.py
------------
Fetch the HLTV Hall of Fame inductees and add those who are not present in the
Active/Retired archive lists as a curated "hall_of_fame" player supplement.

The Hall of Fame page is the source of the supplement roster:
    https://www.hltv.org/hall-of-fame

Existing Active/Retired player cache files are not overwritten. Only inductees
whose player profile is missing from `.cache/hltv_players/` are fetched into
the player cache with `archive: "hall_of_fame"`. The complete inductee mapping
is written to `.cache/hltv_hall_of_fame.json` for `build_data.py`.

Exit codes:
    0  success
    2  Cloudflare session expired / challenge page encountered
    1  other failure
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from fetch_hltv import ChallengeError, Client, parse_player

PROJECT = Path(__file__).resolve().parent.parent
HOF_URL = "https://www.hltv.org/hall-of-fame"


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def parse_hof_page(text):
    from lxml import html as LH

    doc = LH.fromstring(text)
    inductees = []
    seen = set()
    for anchor in doc.xpath('//a[contains(@class,"hof-inductee-banner")]'):
        href = anchor.get("href", "")
        match = re.search(r"/hof/(\d+)/([^/?#]+)", href)
        if not match:
            continue
        inductee_id = match.group(1)
        if inductee_id in seen:
            continue
        seen.add(inductee_id)
        section = anchor.xpath('ancestor::div[contains(@class,"hof-inductees-section")][1]')
        year = None
        if section:
            year_match = re.search(r"(20\d{2})", " ".join(section[0].text_content().split()))
            if year_match:
                year = int(year_match.group(1))
        nickname = anchor.xpath('string(.//div[contains(@class,"banner-nick")])').strip()
        real_name = anchor.xpath('string(.//div[contains(@class,"inductee-country")])').strip()
        inductees.append({
            "id": inductee_id,
            "slug": match.group(2),
            "nickname": nickname or match.group(2),
            "realName": real_name,
            "year": year,
            "hofUrl": "https://www.hltv.org" + href,
        })
    return inductees


def parse_country_from_meta(text):
    match = re.search(r'<meta name="description" content="([^"]+)"', text)
    if not match:
        return ""
    content = html.unescape(match.group(1))
    country_match = re.search(r"\bfrom\s+([^.<]+)\.", content)
    if not country_match:
        return ""
    return country_match.group(1).strip()


def build_reverse_country_map():
    data = json.loads((PROJECT / "scripts" / "country_names_en.json").read_text(encoding="utf-8"))
    reverse = {name.lower(): code for code, name in data.items()}
    # Common HLTV spellings that differ from Intl.DisplayNames.
    reverse.update({
        "czech republic": "CZ",
        "turkey": "TR",
        "türkiye": "TR",
        "russia": "RU",
        "south korea": "KR",
        "north korea": "KP",
        "united states of america": "US",
        "usa": "US",
        "united kingdom": "GB",
        "bosnia and herzegovina": "BA",
        "north macedonia": "MK",
        "ivory coast": "CI",
    })
    return reverse


def main():
    parser = argparse.ArgumentParser(description="Fetch HLTV Hall of Fame inductees and supplemental player profiles.")
    parser.add_argument("--session", default=".cache/hltv_session.json")
    parser.add_argument("--cache", default=".cache")
    parser.add_argument("--interval", type=float, default=1.2)
    parser.add_argument("--refresh", action="store_true", help="Refresh cached hall-of-fame-only profiles (Active/Retired files are never overwritten).")
    args = parser.parse_args()

    cache = Path(args.cache)
    players_dir = cache / "hltv_players"
    players_dir.mkdir(parents=True, exist_ok=True)
    reverse_countries = build_reverse_country_map()
    try:
        client = Client(args.session, interval=args.interval)
    except FileNotFoundError:
        print("Missing browser session file. Run hltv_session.mjs first.", file=sys.stderr)
        return 1

    try:
        _, text = client.get(HOF_URL)
        inductees = parse_hof_page(text)
        if not inductees:
            raise RuntimeError("No Hall of Fame inductees were parsed from HLTV.")
        mapping = {
            "sourceUrl": HOF_URL,
            "fetchedAt": now_iso(),
            "inductees": inductees,
        }
        (cache / "hltv_hall_of_fame.json").write_text(json.dumps(mapping, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Hall of Fame inductees: {len(inductees)}", flush=True)

        for inductee in inductees:
            pid = str(inductee["id"])
            output = players_dir / f"{pid}.json"
            old_archive = None
            if output.exists():
                try:
                    old_archive = json.loads(output.read_text(encoding="utf-8")).get("archive")
                except Exception:
                    old_archive = None
            if output.exists() and not (args.refresh and old_archive == "hall_of_fame"):
                status = "cached"
            else:
                try:
                    final_url, profile_text = client.get(f"https://www.hltv.org/player/{pid}/x")
                    data = parse_player(profile_text, {"id": pid, "archive": "hall_of_fame"})
                    if not data.get("country"):
                        meta_country = parse_country_from_meta(profile_text)
                        if meta_country:
                            data["country"] = meta_country
                            data["countryCode"] = reverse_countries.get(meta_country.lower(), "")
                    # The Hall of Fame is for inactive players. Preserve an explicit
                    # HLTV retired marker, but otherwise label the supplement as inactive.
                    if data.get("status") != "retired" and not data.get("retiredOn"):
                        data["status"] = "inactive"
                        data["currentTeam"] = None
                    data["archive"] = "hall_of_fame"
                    data["finalUrl"] = final_url
                    data["supplement"] = "hall_of_fame"
                    output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                    status = "ok"
                except ChallengeError:
                    raise
                except Exception as exc:
                    status = f"error: {exc!r}"
            print(f"  HoF {pid} {inductee['nickname']} [{inductee['year']}]: {status}", flush=True)
            time.sleep(0.1)
        print(f"Done. Hall of Fame mapping written to {cache / 'hltv_hall_of_fame.json'}", flush=True)
        return 0
    except ChallengeError as exc:
        print(f"HLTV verification required: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:
        print(f"fetch_hof.py failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
