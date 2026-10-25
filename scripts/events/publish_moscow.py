#!/usr/bin/env python3
"""Opt-in server-side publisher to the EXISTING external_events table.

Requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, MOSCOW_PUBLISH_ENABLED=true.
Never runs from browser code. Uses stable source_event_id to update without
touching user-created events. Does not delete events on an empty feed.
"""
import datetime as dt
import hashlib
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

def request(method, path, payload=None):
    base = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    if not base.startswith("https://"):
        raise ValueError("SUPABASE_URL must use HTTPS")
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        base + "/rest/v1/" + path, data=data, method=method,
        headers={"apikey": key, "Authorization": "Bearer " + key,
                 "Content-Type": "application/json", "Prefer": "return=minimal"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read() or b"[]") if method == "GET" else None

def publish(events):
    if not events:
        print("No events; no database writes")
        return
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    allowed_sources = {"kudago"}
    allowed_sources.update(name.strip() for name in os.getenv("MOSCOW_ALLOWED_SOURCES", "").split(",") if name.strip())
    # Fail closed before any write if the batch contains an unapproved event.
    for event in events:
        if event.get("source") not in allowed_sources or event.get("import_status") != "approved":
            raise ValueError("Batch contains an unapproved source or event")
    inserted = updated = 0
    for event in events:
        source = event["source"]
        if source not in allowed_sources:
            raise ValueError("Unapproved event source: " + source)
        if event.get("import_status") != "approved":
            raise ValueError("Event must be explicitly approved before publication")
        source_id = event["external_id"]
        filters = urllib.parse.urlencode({
            "select": "id",
            "source": "eq." + source,
            "source_event_id": "eq." + source_id,
            "limit": "1",
        })
        existing = request("GET", "external_events?" + filters)
        fingerprint = hashlib.sha256((source + "|" + source_id).encode()).hexdigest()
        category_aliases = {"tennis": "sports", "padel": "sports", "theater": "art", "cinema": "culture", "arts": "art", "education": "workshop", "outdoors": "outdoor"}
        category = category_aliases.get(event["category"], event["category"])
        supported = {"music", "nightlife", "sports", "fitness", "outdoor", "wellness", "culture", "art", "festival", "food", "workshop", "networking", "community", "family", "market", "other"}
        if category not in supported:
            category = "other"
        row = {
            "title": event["title"], "description": event["description"],
            "source_url": event["url"], "starts_at": event["start_at"],
            "address": event["address"], "city": "Moscow",
            "lat": event["latitude"], "lng": event["longitude"],
            "coord_precision": "exact", "category": category,
            "timezone": "Europe/Moscow", "status": "active",
            "is_published": True, "import_confidence": 0.9,
            "last_seen_at": now,
        }
        if existing:
            request("PATCH", "external_events?id=eq." + urllib.parse.quote(existing[0]["id"]), row)
            updated += 1
        else:
            row.update({"source": source, "source_event_id": source_id,
                        "fingerprint": fingerprint, "first_seen_at": now})
            request("POST", "external_events", row)
            inserted += 1
    print(f"Published: inserted={inserted}, updated={updated}")

if __name__ == "__main__":
    if os.getenv("MOSCOW_PUBLISH_ENABLED", "").lower() != "true":
        print("Publishing disabled")
    else:
        events = json.loads(Path("data/moscow-events.pending.json").read_text(encoding="utf-8"))
        publish(events)
