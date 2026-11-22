"""Collect the public VDNH programme as a review inventory."""
import datetime as dt
import json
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


def parse_programme(body):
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

    data = unwrap(unwrap(0)["data"])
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


def main():
    events = parse_programme(fetch_bytes(SOURCE_URL, "text/html"))
    export = {
        "source_url": SOURCE_URL,
        "collected_at": dt.datetime.now(TZ).isoformat(),
        "event_count": len(events),
        "events": events,
    }
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(export, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    dated = sum(event["programme_start_date"] is not None for event in events)
    print(f"VDNH: {len(events)} unique listings, {dated} with programme start dates")


if __name__ == "__main__":
    main()
