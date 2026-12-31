#!/usr/bin/env python3
"""Collection-only Moscow snapshots. No database credentials or writes."""
import datetime as dt
import hashlib
import ipaddress
import json
import math
import os
import re
import urllib.parse
import urllib.request
import unicodedata
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Europe/Moscow")
CATEGORIES = {"tennis", "padel", "sports", "music", "theater", "cinema", "arts", "food", "community", "education", "outdoors", "other"}
MAX_BYTES = 4 * 1024 * 1024
MAX_EVENTS = 5000
WINDOW_DAYS = 30


def https_url(value):
    """Require public HTTPS URLs; preserve meaningful query identifiers."""
    if not isinstance(value, str) or not value or any(c.isspace() for c in value):
        raise ValueError("Expected a public HTTPS URL")
    parsed = urllib.parse.urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("HTTPS URL without credentials required")
    if parsed.port not in (None, 443):
        raise ValueError("Only the standard HTTPS port is supported")
    host = parsed.hostname.lower()
    if host == "localhost" or host.endswith((".localhost", ".local", ".internal")) or "." not in host:
        raise ValueError("Public host required")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        address = None
    if address is not None and not address.is_global:
        raise ValueError("Private IP addresses are not allowed")
    return parsed


class SameHostRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old, new = https_url(req.full_url), https_url(newurl)
        if old.hostname.lower() != new.hostname.lower():
            raise ValueError("Cross-host feed redirect is not authorized")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_bytes(url, accept, timeout=20):
    https_url(url)
    request = urllib.request.Request(url, headers={"User-Agent": "LiveSocialEventImporter/0.2", "Accept": accept})
    with urllib.request.build_opener(SameHostRedirect()).open(request, timeout=timeout) as response:
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("Feed response exceeds size limit")
    return body


def fetch_json(url, timeout=20):
    return json.loads(fetch_bytes(url, "application/json", timeout))


def parse_time(value):
    if not isinstance(value, str):
        raise ValueError("Expected an ISO timestamp")
    when = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if when.tzinfo is None or when.utcoffset() is None:
        raise ValueError("Timezone is required")
    return when.astimezone(TZ)


def normalize(raw, source, *, now=None):
    if not isinstance(raw, dict):
        return None
    now = now or dt.datetime.now(TZ)
    try:
        native, occurrence = raw.get("source_event_id"), raw.get("occurrence_id")
        if not isinstance(native, (str, int)) or isinstance(native, bool) or not str(native).strip():
            return None
        if occurrence is not None and (not isinstance(occurrence, (str, int)) or isinstance(occurrence, bool) or not str(occurrence).strip()):
            return None
        title, address, url = raw.get("title"), raw.get("address"), raw.get("url")
        if not isinstance(title, str) or not 3 <= len(title.strip()) <= 300:
            return None
        if not isinstance(address, str) or not address.strip():
            return None
        https_url(url)
        when = parse_time(raw.get("start_at"))
        end = parse_time(raw["end_at"]) if raw.get("end_at") is not None else None
        if end is not None and end < when:
            return None
        if when > now + dt.timedelta(days=WINDOW_DAYS) or (end or when) <= now:
            return None
        if isinstance(raw.get("latitude"), bool) or isinstance(raw.get("longitude"), bool):
            return None
        lat, lng = float(raw["latitude"]), float(raw["longitude"])
        if not (math.isfinite(lat) and math.isfinite(lng) and 55.0 <= lat <= 56.2 and 36.4 <= lng <= 38.4):
            return None
        cancelled = raw.get("cancelled", False)
        if not isinstance(cancelled, bool):
            return None
        updated = parse_time(raw["source_updated_at"]).isoformat() if raw.get("source_updated_at") else None
    except (ValueError, TypeError, KeyError, OverflowError):
        return None
    category = raw.get("category", "other")
    category = category.lower() if isinstance(category, str) else "other"
    if category not in CATEGORIES:
        category = "other"
    # Native provider identity, never mutable title/date/URL. Array encoding
    # avoids delimiter collisions. This is NOT a cross-source fingerprint.
    key = json.dumps([source, str(native).strip(), None if occurrence is None else str(occurrence).strip()], separators=(",", ":"), ensure_ascii=False)
    return {
        "external_id": hashlib.sha256(key.encode()).hexdigest(),
        "source_event_id": str(native).strip(),
        "occurrence_id": None if occurrence is None else str(occurrence).strip(),
        "source": source, "title": title.strip(), "category": category,
        "start_at": when.isoformat(), "end_at": end.isoformat() if end else None,
        "address": address.strip()[:300],
        "venue_name": raw.get("venue_name") if isinstance(raw.get("venue_name"), str) else None,
        "latitude": lat, "longitude": lng, "url": url,
        "description": raw.get("description", "")[:1500] if isinstance(raw.get("description", ""), str) else "",
        "cancelled": cancelled, "source_updated_at": updated,
        "coord_precision": "unknown", "import_status": "pending_review",
    }


def configured_feeds(value):
    feeds = json.loads(value or "[]")
    if not isinstance(feeds, list):
        raise ValueError("MOSCOW_EVENT_FEEDS must be a JSON list")
    names = set()
    for feed in feeds:
        if not isinstance(feed, dict) or not isinstance(feed.get("name"), str):
            raise ValueError("Each feed requires a unique source name and URL")
        name = feed["name"]
        if not re.fullmatch(r"[a-z][a-z0-9_]{0,63}", name) or name in {"kudago", "mmdm"} or name in names:
            raise ValueError("Duplicate, reserved or invalid source name")
        https_url(feed.get("url"))
        names.add(name)
    return feeds


def collect_source(name, fetch, now):
    """Invalid or truncated snapshots must never justify retirement."""
    events = {}
    report = {"source": name, "status": "ok", "complete": True, "fetched": 0, "accepted": 0, "rejected": 0, "deduplicated": 0, "error": None}
    try:
        rows = fetch()
        for item in rows:
            report["fetched"] += 1
            if report["fetched"] > MAX_EVENTS:
                raise ValueError("Feed event limit exceeded")
            event = normalize(item, name, now=now)
            if event is None:
                report["rejected"] += 1
                continue
            identity = event["external_id"]
            if identity in events:
                if events[identity] != event:
                    raise ValueError("Conflicting rows share a source occurrence identity")
                report["deduplicated"] += 1
            events[identity] = event
        if report["rejected"]:
            report.update(status="partial", complete=False)
    except Exception:
        # Transport errors can contain signed URLs: never copy them to artifacts.
        report.update(status="failed", complete=False, error="Source fetch, schema, pagination or identity validation failed")
    report["accepted"] = len(events)
    report["empty"] = not events
    return list(events.values()), report



def cross_source_duplicate_candidates(events):
    """Return conservative review candidates; never merge or retire source rows."""
    groups = {}
    for event in events:
        title = " ".join(
            "".join(ch if ch.isalnum() else " " for ch in unicodedata.normalize("NFKC", event["title"]).casefold()).split()
        )
        address = " ".join(
            "".join(ch if ch.isalnum() else " " for ch in unicodedata.normalize("NFKC", event["address"]).casefold()).split()
        )
        # normalize() already converts all instants to Europe/Moscow.
        key = (title, event["start_at"], address)
        groups.setdefault(key, []).append(event)
    candidates = []
    for (title, starts_at, address), rows in groups.items():
        sources = sorted({row["source"] for row in rows})
        if len(sources) < 2:
            continue
        candidates.append({
            "title": rows[0]["title"],
            "starts_at": starts_at,
            "address": rows[0]["address"],
            "sources": sources,
            "external_ids": sorted({row["external_id"] for row in rows}),
        })
    return sorted(candidates, key=lambda item: (item["starts_at"], item["title"].casefold(), item["address"].casefold()))


def main():
    now = dt.datetime.now(TZ)
    events, reports = [], []
    config_error = False
    try:
        feeds = configured_feeds(os.getenv("MOSCOW_EVENT_FEEDS"))
    except (ValueError, TypeError):
        feeds, config_error = [], True
        reports.append({"source": "configuration", "status": "failed", "complete": False, "error": "Invalid feed configuration"})
    for feed in feeds:
        def fetch_feed(feed=feed):
            data = fetch_json(feed["url"])
            if not isinstance(data, list):
                raise ValueError("Expected a JSON array")
            return data
        rows, report = collect_source(feed["name"], fetch_feed, now)
        events.extend(rows)
        reports.append(report)
    if not config_error and os.getenv("KUDAGO_ENABLED", "false").lower() == "true":
        from kudago import fetch_kudago
        rows, report = collect_source("kudago", lambda: fetch_kudago(now=now), now)
        events.extend(rows)
        reports.append(report)
    if not config_error and os.getenv("MMDM_ENABLED", "false").lower() == "true":
        from mmdm import fetch_mmdm
        rows, report = collect_source("mmdm", lambda: fetch_mmdm(now), now)
        # The visible listings page is a selection. Absence cannot retire an event.
        report["complete"] = False
        events.extend(rows)
        reports.append(report)
    target = Path("data/moscow-events.pending.json")
    target.parent.mkdir(parents=True, exist_ok=True)
    snapshot = {
        "schema_version": 2, "generated_at": now.isoformat(), "city": "Moscow",
        "window": {"from": now.isoformat(), "to": (now + dt.timedelta(days=WINDOW_DAYS)).isoformat()},
        "publishable": False, "sources": reports, "events": events,
        "cross_source_duplicate_candidates": cross_source_duplicate_candidates(events),
    }
    target.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(f"Collection only: {len(events)} events, {len(reports)} source reports; no database writes")
    return 1 if any(r["status"] != "ok" for r in reports) else 0


if __name__ == "__main__":
    raise SystemExit(main())
