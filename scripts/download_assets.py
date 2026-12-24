#!/usr/bin/env python3
"""
download_assets.py
------------------
Download local WebP portraits for every cached HLTV player and coach, and PNG
flags for every country / region referenced by players, teams and coaches.

Keeping images local makes the page fully usable offline. WebP keeps the
expanded roster (players + coaches) compact.

Requirements:
    pip install Pillow

Usage:
    python scripts/download_assets.py
    python scripts/download_assets.py --force
"""
from __future__ import annotations

import argparse
import concurrent.futures
import http.client
import io
import json
import queue
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

try:
    from PIL import Image
except ImportError as exc:  # pragma: no cover
    raise SystemExit("Missing dependency: Pillow. Install it with: python -m pip install Pillow") from exc

PROJECT = Path(__file__).resolve().parent.parent
PLAYER_DIR = PROJECT / "assets" / "players"
COACH_DIR = PROJECT / "assets" / "coaches"
FLAG_DIR = PROJECT / "assets" / "flags"
PHOTO_MAX = (420, 520)
COACH_PHOTO_MAX = (260, 300)


def fetch_bytes(url, headers, timeout=45, retries=3):
    last_error = None
    for attempt in range(retries):
        try:
            request = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read(), response.headers.get("content-type", "")
        except Exception as exc:
            last_error = exc
            time.sleep(1.2 + attempt * 2)
    raise last_error


class ImageFetcher:
    """Keep one HTTPS connection alive when downloading from img-cdn.hltv.org."""

    def __init__(self, headers, timeout=30):
        self.headers = {
            "User-Agent": headers["User-Agent"],
            "Cookie": headers["Cookie"],
            "Referer": "https://www.hltv.org/",
            "Accept": "image/webp,image/png,image/*;q=0.8",
            "Accept-Encoding": "identity",
        }
        self.timeout = timeout
        self.connection = None

    def close(self):
        if self.connection is not None:
            try:
                self.connection.close()
            except Exception:
                pass
            self.connection = None

    def _connect(self, host):
        self.close()
        self.connection = http.client.HTTPSConnection(host, timeout=self.timeout)

    def get(self, url):
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme != "https" or parsed.netloc != "img-cdn.hltv.org":
            data, _ = fetch_bytes(url, self.headers | {"Referer": "https://www.hltv.org/"})
            return data
        path = parsed.path + (f"?{parsed.query}" if parsed.query else "")
        last_error = None
        for attempt in range(4):
            try:
                if self.connection is None:
                    self._connect(parsed.netloc)
                self.connection.request("GET", path, headers=self.headers)
                response = self.connection.getresponse()
                data = response.read()
                if response.getheader("Connection", "").lower() == "close":
                    self.close()
                if response.status != 200:
                    raise RuntimeError(f"HTTP {response.status} for {url}")
                return data
            except Exception as exc:
                last_error = exc
                self.close()
                time.sleep(0.6 + attempt * 1.2)
        raise last_error


def save_webp(data, output: Path, max_size):
    output.parent.mkdir(parents=True, exist_ok=True)
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        output.write_bytes(data)
        return output.stat().st_size
    image = Image.open(io.BytesIO(data))
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA")
    image.thumbnail(max_size, Image.Resampling.LANCZOS)
    image.save(output, format="WEBP", quality=82, method=6)
    return output.stat().st_size


def download_person_photo(person, kind, headers, force=False, fetcher=None):
    pid = str(person.get("hltvId") or person.get("id"))
    output_dir = PLAYER_DIR if kind == "player" else COACH_DIR
    output = output_dir / f"{pid}.webp"
    if output.exists() and output.stat().st_size > 500 and not force:
        return pid, "cached"
    url = person.get("photo")
    if not url:
        return pid, "no-url"
    try:
        data = fetcher.get(url) if fetcher is not None else fetch_bytes(url, headers)[0]
        save_webp(data, output, PHOTO_MAX if kind == "player" else COACH_PHOTO_MAX)
        return pid, "ok"
    except Exception as exc:
        return pid, f"error {exc!r}"


def download_flag(code, headers, force=False):
    code = str(code).upper()
    output = FLAG_DIR / f"{code.lower()}.png"
    if output.exists() and output.stat().st_size > 50 and not force:
        return code, "cached"
    # flagcdn.com handles normal ISO-3166-1 alpha-2 codes.
    if len(code) == 2:
        try:
            data, _ = fetch_bytes(
                f"https://flagcdn.com/w40/{code.lower()}.png",
                {"User-Agent": headers["User-Agent"]},
                timeout=25,
                retries=2,
            )
            if data[:8] == b"\x89PNG\r\n\x1a\n":
                output.write_bytes(data)
                return code, "ok"
        except Exception:
            pass
    # HLTV also has flags for regions such as EU / NAM / SAM / WLD.
    try:
        data, _ = fetch_bytes(
            f"https://www.hltv.org/img/static/flags/30x20/{code}.gif",
            headers,
            timeout=30,
            retries=2,
        )
        FLAG_DIR.mkdir(parents=True, exist_ok=True)
        Image.open(io.BytesIO(data)).convert("RGBA").save(output, format="PNG")
        return code, "ok-hltv"
    except Exception as exc:
        return code, f"error {exc!r}"


def load_cache_dir(directory):
    return [json.loads(path.read_text(encoding="utf-8")) for path in sorted(directory.glob("*.json"))]


def main():
    parser = argparse.ArgumentParser(description="Download player/coach portraits and flags.")
    parser.add_argument("--session", default=".cache/hltv_session.json")
    parser.add_argument("--cache", default=".cache")
    parser.add_argument("--force", action="store_true", help="Re-download assets even if files already exist.")
    parser.add_argument("--players-only", action="store_true", help="Fetch only player portraits and their flags.")
    parser.add_argument("--photo-workers", type=int, default=4, help="Parallel persistent image connections.")
    parser.add_argument("--flags-only", action="store_true", help="Only fetch flag images, skip portraits.")
    args = parser.parse_args()

    cache = Path(args.cache)
    session = json.loads(Path(args.session).read_text(encoding="utf-8"))
    user_agent = session.get("userAgent") or "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    cookie = "; ".join(f"{item['name']}={item['value']}" for item in session.get("cookies", []))
    hltv_headers = {
        "User-Agent": user_agent,
        "Cookie": cookie,
        "Referer": "https://www.hltv.org/",
        "Accept": "image/webp,image/png,image/*;q=0.8",
    }

    players = load_cache_dir(cache / "hltv_players")
    coaches = [] if args.players_only else load_cache_dir(cache / "hltv_coaches")
    teams = [] if args.players_only else load_cache_dir(cache / "hltv_teams")
    PLAYER_DIR.mkdir(parents=True, exist_ok=True)
    COACH_DIR.mkdir(parents=True, exist_ok=True)
    FLAG_DIR.mkdir(parents=True, exist_ok=True)

    codes = {p.get("countryCode") for p in players if p.get("countryCode")}
    codes |= {c.get("countryCode") for c in coaches if c.get("countryCode")}
    codes |= {t.get("countryCode") for t in teams if t.get("countryCode")}
    codes = {code.upper() for code in codes}
    print(f"Players: {len(players)} | Coaches: {len(coaches)} | Flags: {len(codes)}", flush=True)

    failures = []
    if not args.flags_only:
        task_queue = queue.Queue()
        for kind, people in (("player", players), ("coach", coaches)):
            for person in people:
                task_queue.put((kind, person))
        total_people = task_queue.qsize()
        processed = 0
        processed_lock = threading.Lock()
        failure_lock = threading.Lock()

        def photo_worker():
            nonlocal processed
            fetcher = ImageFetcher(hltv_headers)
            try:
                while True:
                    try:
                        kind, person = task_queue.get_nowait()
                    except queue.Empty:
                        return
                    try:
                        pid, status = download_person_photo(person, kind, hltv_headers, args.force, fetcher)
                        if status.startswith("error"):
                            with failure_lock:
                                failures.append((kind, pid, status))
                            print("  photo failed", kind, pid, status, flush=True)
                        with processed_lock:
                            processed += 1
                            if processed % 50 == 0 or processed == total_people:
                                print(f"  photos {processed}/{total_people}", flush=True)
                    finally:
                        task_queue.task_done()
            finally:
                fetcher.close()

        workers = max(1, args.photo_workers)
        threads = [threading.Thread(target=photo_worker, daemon=True) for _ in range(workers)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

    flag_failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as executor:
        for res in executor.map(lambda code: download_flag(code, hltv_headers, args.force), sorted(codes)):
            code, status = res
            if status.startswith("error"):
                flag_failures.append((code, status))
                print("  flag failed", code, status, flush=True)

    missing_photos = [
        p.get("hltvId") for p in players
        if p.get("photo") and not (PLAYER_DIR / f"{p.get('hltvId')}.webp").exists()
    ]
    missing_coach_photos = [
        c.get("id") for c in coaches
        if c.get("photo") and not (COACH_DIR / f"{c.get('id')}.webp").exists()
    ]
    missing_flags = [code for code in sorted(codes) if not (FLAG_DIR / f"{code.lower()}.png").exists()]
    print(
        f"Portraits and flags processed. Missing player photos: {len(missing_photos)}; "
        f"coach photos: {len(missing_coach_photos)}; flags: {len(missing_flags)}",
        flush=True,
    )
    if failures or flag_failures or (not args.flags_only and (missing_photos or missing_coach_photos)) or missing_flags:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
