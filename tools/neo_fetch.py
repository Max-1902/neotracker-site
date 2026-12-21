#!/usr/bin/env python3
"""
NEO cache: fetch NASA NeoWs once an hour and publish static JSON for the app.

Every run:
  1. Downloads the NeoWs /feed in 7-day chunks (NASA's per-request limit):
       week.json    detailed=true,  UTC yesterday .. today+7   (weekly screen)
       feed60.json  detailed=false, UTC yesterday .. today+61  (60-day screen)
     The extra day on each side covers every user's time zone; the app
     keeps only the dates it wants. About 11 NASA requests per run.
  2. Writes them into a new snapshot folder, then atomically points
     `current` at it, so a half-written file is never published.
  3. Deletes snapshots older than MAX_AGE_HOURS (6), except the one
     `current` points to: if NASA is down for longer than 6 hours,
     users keep the last good data instead of getting errors.

If any chunk fails after retries, nothing is published and the previous
snapshot stays live. Standard library only.

Env:
  NASA_API_KEY   required
  NEO_DATA_DIR   default /var/lib/neo-cache
  MAX_AGE_HOURS  default 6
"""

import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

FEED_URL = "https://api.nasa.gov/neo/rest/v1/feed"
CHUNK_DAYS = 7
RETRIES = 4
TIMEOUT = 60

DATA_DIR = Path(os.environ.get("NEO_DATA_DIR", "/var/lib/neo-cache"))
SNAPSHOTS = DATA_DIR / "snapshots"
CURRENT = DATA_DIR / "current"
MAX_AGE = timedelta(hours=float(os.environ.get("MAX_AGE_HOURS", "6")))


def log(msg: str) -> None:
    print(msg, flush=True)


def fetch_chunk(key: str, start, end, detailed: bool) -> dict:
    params = {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "api_key": key,
    }
    if detailed:
        params["detailed"] = "true"
    url = f"{FEED_URL}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "neo-cache/1.0"})

    delay = 5
    for attempt in range(1, RETRIES + 1):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                remaining = resp.headers.get("X-RateLimit-Remaining")
                body = json.load(resp)
            if not isinstance(body.get("near_earth_objects"), dict):
                raise ValueError("response has no near_earth_objects")
            check_chunk(body["near_earth_objects"], start, end)
            log(f"  {start}..{end} detailed={detailed}: ok "
                f"({body.get('element_count', '?')} objects, rate limit left {remaining})")
            return body["near_earth_objects"]
        except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
            # Never log the URL: it contains the key. Our own ValueError
            # messages are safe and say what was wrong with the data.
            status = getattr(exc, "code", None)
            reason = exc if type(exc) is ValueError else (status or type(exc).__name__)
            log(f"  {start}..{end}: attempt {attempt} failed ({reason})")
            if status in (401, 403):
                raise SystemExit("NASA rejected the API key (HTTP %s)" % status)
            if attempt == RETRIES:
                raise
            time.sleep(delay)
            delay *= 2


def check_chunk(objects_by_date: dict, start, end) -> None:
    """Refuse an answer that looks normal but can't be right, so the last good
    data stays live instead of the app showing days without asteroids as fact.
    NASA normally lists every requested day with 2 or more approaches (Dec 2026:
    2-12 a day). A single empty day is allowed; two in one chunk are not."""
    days = {(start + timedelta(days=i)).isoformat() for i in range((end - start).days + 1)}
    extra = set(objects_by_date) - days
    if extra:
        raise ValueError(f"dates outside the request: {', '.join(sorted(extra)[:3])}")
    for day, neos in objects_by_date.items():
        if not isinstance(neos, list):
            raise ValueError(f"{day} is not a list")
    empty = sorted(d for d in days if not objects_by_date.get(d))
    if len(empty) > 1:
        raise ValueError(f"{len(empty)} of {len(days)} days missing or empty: {', '.join(empty[:3])}")


API_KEY_PARAM = re.compile(r"([?&])api_key=[^&#\"\s]*&?")


def scrub(value):
    """Remove api_key=... from every string at any depth.
    NeoWs embeds the key in `links.self` and in `sentry_data` URLs."""
    if isinstance(value, dict):
        return {k: scrub(v) for k, v in value.items()}
    if isinstance(value, list):
        return [scrub(v) for v in value]
    if isinstance(value, str) and "api_key=" in value:
        return API_KEY_PARAM.sub(lambda m: m.group(1), value).rstrip("?&")
    return value


def strip_links(objects_by_date: dict) -> dict:
    """Drop NASA's self-links (unused, shrink the file) and scrub any key."""
    for neos in objects_by_date.values():
        for neo in neos:
            neo.pop("links", None)
    return scrub(objects_by_date)


def fetch_range(key: str, first, last, detailed: bool) -> dict:
    merged: dict = {}
    start = first
    while start <= last:
        end = min(start + timedelta(days=CHUNK_DAYS - 1), last)
        merged.update(fetch_chunk(key, start, end, detailed))
        start = end + timedelta(days=1)
    return strip_links(merged)


def write_json(path: Path, generated_at: str, first, last, detailed: bool, objects: dict) -> int:
    count = sum(len(v) for v in objects.values())
    payload = {
        "generated_at": generated_at,
        "start_date": first.isoformat(),
        "end_date": last.isoformat(),
        "detailed": detailed,
        "element_count": count,
        "near_earth_objects": dict(sorted(objects.items())),
    }
    with open(path, "w") as f:
        json.dump(payload, f, separators=(",", ":"))
    return count


def publish(snapshot: Path) -> None:
    tmp = DATA_DIR / ".current.tmp"
    if tmp.is_symlink() or tmp.exists():
        tmp.unlink()
    os.symlink(snapshot.relative_to(DATA_DIR), tmp)
    os.replace(tmp, CURRENT)  # atomic swap


def prune(now: datetime) -> None:
    live = CURRENT.resolve() if CURRENT.exists() else None
    for snap in sorted(SNAPSHOTS.iterdir()):
        if not snap.is_dir() or snap.resolve() == live:
            continue
        try:
            made = datetime.strptime(snap.name, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        if now - made > MAX_AGE:
            shutil.rmtree(snap)
            log(f"deleted {snap.name} (older than {MAX_AGE})")


def main() -> int:
    key = os.environ.get("NASA_API_KEY", "").strip()
    if not key:
        log("NASA_API_KEY is not set")
        return 1

    SNAPSHOTS.mkdir(parents=True, exist_ok=True)
    # Leftovers from a run killed mid-write (power cut); runs never overlap
    for stale in SNAPSHOTS.glob(".*.partial"):
        shutil.rmtree(stale, ignore_errors=True)
    now = datetime.now(timezone.utc)
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    generated_at = now.isoformat(timespec="seconds")
    today = now.date()
    yesterday = today - timedelta(days=1)

    log(f"fetch {stamp}")
    try:
        week = fetch_range(key, yesterday, today + timedelta(days=7), detailed=True)
        feed60 = fetch_range(key, yesterday, today + timedelta(days=61), detailed=False)
    except Exception as exc:  # keep the previous snapshot live
        log(f"fetch failed, keeping previous data: {type(exc).__name__}: {exc}")
        prune(now)
        return 1

    work = SNAPSHOTS / f".{stamp}.partial"
    work.mkdir()
    n_week = write_json(work / "week.json", generated_at, yesterday, today + timedelta(days=7), True, week)
    n_60 = write_json(work / "feed60.json", generated_at, yesterday, today + timedelta(days=61), False, feed60)
    with open(work / "meta.json", "w") as f:
        json.dump({"generated_at": generated_at, "week_count": n_week, "feed60_count": n_60,
                   "next_update_minutes": 60}, f)
    # Last line of defence: never publish a file that contains the key
    for p in work.iterdir():
        if key.encode() in p.read_bytes():
            shutil.rmtree(work)
            log(f"REFUSING TO PUBLISH: API key found in {p.name}; previous data stays live")
            return 1
        p.chmod(0o644)
    work.chmod(0o755)

    snapshot = SNAPSHOTS / stamp
    work.rename(snapshot)
    publish(snapshot)
    log(f"published {stamp}: week={n_week} feed60={n_60}")

    prune(now)
    return 0


if __name__ == "__main__":
    sys.exit(main())
