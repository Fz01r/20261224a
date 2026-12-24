#!/usr/bin/env python3
"""
fetch_hltv_event_players.py
---------------------------
Fetch supplemental player profiles for players who participated in HLTV
Majors or Big events (the "gold/silver" event filters) but are not in the
Active/Retired archive lists.

The candidate set and event participation totals come from
`.cache/hltv_event_participants.json`, generated from HLTV's stats filters:
    matchType=Majors   and   matchType=BigEvents
with no minimum map count and all CS:GO / CS2 versions.

Only candidates whose player cache file is missing are fetched. Their archive
is saved as `event_supplement`; retired players keep their retired status,
active-team players keep an active status, and other no-team players are
labelled inactive.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import json
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from fetch_hltv import ChallengeError, Client, parse_player
from fetch_hof import build_reverse_country_map, parse_country_from_meta

PROJECT = Path(__file__).resolve().parent.parent


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def main():
    parser = argparse.ArgumentParser(description="Fetch HLTV Major/Big-event supplemental players.")
    parser.add_argument("--session", default=".cache/hltv_session.json")
    parser.add_argument("--cache", default=".cache")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--interval", type=float, default=1.0)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--refresh", action="store_true", help="Refresh event_supplement profiles (Active/Retired/HoF files are never overwritten).")
    args = parser.parse_args()

    cache = Path(args.cache)
    players_dir = cache / "hltv_players"
    players_dir.mkdir(parents=True, exist_ok=True)
    mapping = json.loads((cache / "hltv_event_participants.json").read_text(encoding="utf-8"))
    event_ids = sorted(mapping.get("players", {}))
    missing = []
    for pid in event_ids:
        output = players_dir / f"{pid}.json"
        if not output.exists():
            missing.append(pid)
            continue
        if args.refresh:
            try:
                if json.loads(output.read_text(encoding="utf-8")).get("archive") == "event_supplement":
                    missing.append(pid)
            except Exception:
                pass
    if args.limit > 0:
        missing = missing[: args.limit]
    print(f"Event candidates: {len(event_ids)}; player profile tasks: {len(missing)}", flush=True)
    if not missing:
        return 0

    reverse_countries = build_reverse_country_map()
    client = Client(args.session, interval=args.interval)
    challenge = threading.Event()
    results = []

    def work(pid):
        if challenge.is_set():
            return pid, "cancelled", None
        url = f"https://www.hltv.org/player/{pid}/x"
        try:
            final_url, text = client.get(url)
            data = parse_player(text, {"id": pid, "archive": "event_supplement"})
            if not data.get("country"):
                meta_country = parse_country_from_meta(text)
                if meta_country:
                    data["country"] = meta_country
                    data["countryCode"] = reverse_countries.get(meta_country.lower(), "")
            status = data.get("status") or ""
            if status == "retired" or data.get("retiredOn"):
                data["status"] = "retired"
                data["archive"] = "event_supplement"
            elif data.get("currentTeam") and data.get("teamRole") == "player":
                data["status"] = "active"
                data["archive"] = "event_supplement"
            else:
                data["status"] = "inactive"
                data["currentTeam"] = None
                data["archive"] = "event_supplement"
            data["supplement"] = "major_big_events"
            data["fetchedAt"] = now_iso()
            data["finalUrl"] = final_url
            output = players_dir / f"{pid}.json"
            tmp = output.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            tmp.replace(output)
            return pid, "ok", None
        except ChallengeError:
            challenge.set()
            return pid, "challenge", None
        except Exception as exc:
            return pid, "error", repr(exc)

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as executor:
        futures = [executor.submit(work, pid) for pid in missing]
        for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
            result = future.result()
            results.append(result)
            if index % 25 == 0 or index == len(futures):
                print(f"event players {index}/{len(futures)}", flush=True)

    errors = [(pid, err) for pid, status, err in results if status == "error"]
    if challenge.is_set():
        print("HLTV verification expired while fetching event players.", file=sys.stderr)
        return 2
    if errors:
        print(f"{len(errors)} event player profiles failed; rerun to resume. First errors: {errors[:5]}", file=sys.stderr)
        return 1
    print(f"Done. {sum(1 for _, status, _ in results if status == 'ok')} event profiles fetched.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
