"""Collect the public VDNH programme as a review inventory."""
import datetime as dt
import json
import time
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from collect_moscow import TZ, fetch_bytes

SOURCE_URL = "https://vdnh.ru/events/"
TARGET = Path("data/moscow-vdnh-events.json")


class ProgrammePayload(HTMLParser):
    def __init__(self):
        super().__init__()
        self.reading = False
        self.chunks = []

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            self.reading = dict(attrs).get("id") == "__NUXT_DATA__"

    def handle_endtag(self, tag):
        if tag == "script":
            self.reading = False

    def handle_data(self, data):
        if self.reading:
            self.chunks.append(data)


def programme_data(body):
    parser = ProgrammePayload()
    parser.feed(body.decode("utf-8"))
    payload = json.loads("".join(parser.chunks))

    def resolve(ref):
        if type(ref) is not int or ref >= len(payload):
            raise ValueError("Invalid VDNH programme reference")
        return payload[ref] if ref >= 0 else None

    def unwrap(ref):
        entry = resolve(ref)
        while isinstance(entry, list) and len(entry) == 2 and entry[0] in ("Reactive", "ShallowReactive"):
            entry = resolve(entry[1])
        return entry

    return unwrap(unwrap(0)["data"]), resolve


def parse_programme(body):
    data, resolve = programme_data(body)
    page = resolve(data["page//events//"])
    config = resolve(page["config"])
    cards = resolve(config["events"])
    if not cards:
        raise ValueError("VDNH programme is empty")

    events = {}
    for ref in cards:
        item = resolve(ref)
        native_id = resolve(item["id"])
        title = resolve(item["name"])
        link = resolve(item.get("link", -1)) or resolve(item.get("url", -1))
        if type(native_id) is not int or native_id <= 0 or not title or not link:
            raise ValueError("Invalid VDNH listing")
        url = urljoin(SOURCE_URL, link)
        if urlsplit(url).scheme != "https" or not urlsplit(url).hostname:
            raise ValueError("Invalid VDNH listing URL")
        schedule = resolve(item.get("schedule", -1)) or {}
        start = resolve(schedule.get("action_start_date", -1))
        end = resolve(schedule.get("action_end_date", -1))
        categories = [
            resolve(resolve(category)["name"])
            for category in resolve(item.get("eventTypes", -1)) or []
        ]
        event = {
            "source": "vdnh", "source_event_id": native_id, "title": title,
            "city": "Москва", "venue": "ВДНХ", "url": url,
            "programme_start_date": dt.date.fromisoformat(start[:10]).isoformat() if start else None,
            "programme_end_date": dt.date.fromisoformat(end[:10]).isoformat() if end else None,
            "categories": categories,
        }
        if native_id in events and events[native_id] != event:
            raise ValueError("Conflicting VDNH listings share an ID")
        events[native_id] = event
    return list(events.values())


def parse_detail(body, expected_title):
    data, resolve = programme_data(body)
    details = [resolve(ref) for key, ref in data.items() if key.startswith("modules/events/")]
    if len(details) != 1:
        raise ValueError("Expected one VDNH event detail")
    detail = details[0]
    if " ".join(resolve(detail["name"]).split()) != " ".join(expected_title.split()):
        raise ValueError("VDNH event detail title differs from the listing")

    venues = []
    for ref in resolve(detail.get("places", -1)) or []:
        place = resolve(ref)
        point = resolve(place.get("point", -1)) or {}
        lat = resolve(point.get("lat", -1))
        lng = resolve(point.get("lng", -1))
        venue = {"name": resolve(place["name"])}
        if lat is not None and lng is not None:
            lat, lng = float(lat), float(lng)
            if 55.0 <= lat <= 56.2 and 36.4 <= lng <= 38.4:
                venue.update(latitude=lat, longitude=lng)
        venues.append(venue)

    schedules = []
    for ref in resolve(detail.get("constructors", -1)) or []:
        block = resolve(ref)
        if resolve(block.get("type", -1)) != 2:
            continue
        schedule = resolve(block["content"])
        if not isinstance(schedule, dict) or "items" not in schedule:
            continue
        rules = []
        for rule_ref in resolve(schedule["items"]) or []:
            rule = resolve(rule_ref)
            rules.append({
                "type": resolve(rule.get("type", -1)),
                "week_days": [resolve(day) for day in resolve(rule.get("week_days", -1)) or []],
                "dates": [resolve(date) for date in resolve(rule.get("date", -1)) or []],
                "work_time": resolve(rule.get("work_time", -1)),
            })
        schedules.append({
            "programme_start": resolve(schedule.get("action_start_date", -1)),
            "programme_end": resolve(schedule.get("action_end_date", -1)),
            "rules": rules,
        })
    return {"venues": venues, "source_schedules": schedules}


def enrich_listing(event):
    parts = urlsplit(event["url"])
    if parts.netloc != "vdnh.ru" or not parts.path.startswith("/events/"):
        return {**event, "detail_status": "unsupported_url"}
    try:
        detail = parse_detail(fetch_bytes(event["url"], "text/html", timeout=8), event["title"])
    except (OSError, ValueError, KeyError, TypeError, IndexError):
        return {**event, "detail_status": "unavailable"}
    return {**event, "detail_status": "parsed", **detail}


def unavailable_export():
    return {
        "source_url": SOURCE_URL,
        "collected_at": dt.datetime.now(TZ).isoformat(),
        "status": "unavailable",
        "complete": False,
        "error": "VDNH programme transport failed after bounded retries",
        "event_count": 0,
        "detail_count": 0,
        "events": [],
    }


def main():
    body = None
    for attempt in range(3):
        try:
            body = fetch_bytes(SOURCE_URL, "text/html", timeout=25)
            break
        except (OSError, urllib.error.URLError):
            if attempt == 2:
                export = unavailable_export()
                TARGET.parent.mkdir(parents=True, exist_ok=True)
                TARGET.write_text(json.dumps(export, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                print("VDNH: source unavailable after 3 attempts; wrote an explicitly incomplete review artifact", flush=True)
                return 0
            print("VDNH programme request failed; retrying", flush=True)
            time.sleep(2 ** attempt)

    events = parse_programme(body)
    with ThreadPoolExecutor(max_workers=4) as pool:
        events = list(pool.map(enrich_listing, events))
    detailed = sum(event["detail_status"] == "parsed" for event in events)
    export = {
        "source_url": SOURCE_URL,
        "collected_at": dt.datetime.now(TZ).isoformat(),
        "status": "ok",
        "complete": True,
        "event_count": len(events),
        "detail_count": detailed,
        "events": events,
    }
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(export, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    dated = sum(event["programme_start_date"] is not None for event in events)
    print(f"VDNH: {len(events)} listings, {detailed} detail pages parsed, {dated} programme start dates")


if __name__ == "__main__":
    main()
