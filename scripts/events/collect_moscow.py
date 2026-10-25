#!/usr/bin/env python3
"""Fetch authorized JSON event feeds, normalize and validate Moscow events."""
import datetime as dt
import hashlib
import json
import os
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Moscow")
CATEGORIES = {"tennis", "padel", "sports", "music", "theater", "cinema", "arts", "food", "community", "education", "outdoors", "other"}

def normalize(raw, source):
    if not isinstance(raw, dict):
        return None
    title = str(raw.get("title") or "").strip()
    address = str(raw.get("address") or "").strip()
    url = str(raw.get("url") or "").strip()
    start = str(raw.get("start_at") or "").strip()
    try:
        when = dt.datetime.fromisoformat(start.replace("Z", "+00:00"))
        if when.tzinfo is None:
            return None
        when = when.astimezone(TZ)
        lat, lng = float(raw["latitude"]), float(raw["longitude"])
    except (ValueError, TypeError, KeyError, OverflowError):
        return None
    if not (55.0 <= lat <= 56.2 and 36.4 <= lng <= 38.4):
        return None
    if when <= dt.datetime.now(TZ) or not title or not address or not url.startswith("https://"):
        return None
    category = str(raw.get("category") or "other").lower()
    if category not in CATEGORIES:
        category = "other"
    stable = (source + "|" + url.split("?")[0].rstrip("/") + "|" + when.isoformat()).encode()
    return {
        "external_id": hashlib.sha256(stable).hexdigest()[:24],
        "source": source, "title": title[:180], "category": category,
        "start_at": when.isoformat(), "address": address[:300],
        "latitude": lat, "longitude": lng, "url": url,
        "description": str(raw.get("description") or "")[:1500],
        "import_status": "pending_review"
    }

def main():
    feeds = json.loads(os.getenv("MOSCOW_EVENT_FEEDS") or "[]")
    if not isinstance(feeds, list):
        raise ValueError("MOSCOW_EVENT_FEEDS must be a JSON list")
    results = {}
    for feed in feeds:
        name, url = feed["name"], feed["url"]
        if not url.startswith("https://"):
            raise ValueError("HTTPS feed required")
        req = urllib.request.Request(url, headers={"User-Agent": "LiveSocialEventImporter/0.1"})
        with urllib.request.urlopen(req, timeout=20) as response:
            data = json.load(response)
        if not isinstance(data, list):
            raise ValueError(f"{name}: expected a JSON array")
        for item in data[:5000]:
            event = normalize(item, name)
            if event:
                results[event["external_id"]] = event
    if os.getenv("KUDAGO_ENABLED", "false").lower() == "true":
        from kudago import fetch_kudago
        for item in fetch_kudago():
            event = normalize(item, "kudago")
            if event:
                results[event["external_id"]] = event
    target = Path("data/moscow-events.pending.json")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(list(results.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Validated {len(results)} future events from {len(feeds)} feeds")

if __name__ == "__main__":
    main()
