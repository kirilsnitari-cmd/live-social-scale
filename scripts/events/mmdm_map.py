"""Build a standalone venue-map preview from a Moscow collection snapshot."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from collect_moscow import parse_time


def preview_data(snapshot):
    if snapshot.get("schema_version") != 2 or snapshot.get("city") != "Moscow":
        raise ValueError("Expected a Moscow v2 snapshot")
    reports = [s for s in snapshot["sources"] if s["source"] == "mmdm"]
    if len(reports) != 1 or reports[0]["status"] != "ok":
        raise ValueError("A successful House of Music collection is required")
    generated = parse_time(snapshot["generated_at"])
    sessions = {}
    for row in snapshot["events"]:
        if row["source"] != "mmdm" or row["cancelled"] is not False:
            continue
        start = parse_time(row["start_at"])
        if start <= generated:
            continue
        url = urlsplit(row["url"])
        native = row["source_event_id"]
        if (url.scheme != "https" or url.netloc != "www.mmdm.ru" or not url.path.startswith("/event/")
                or not re.fullmatch(r"[0-9]+", native) or parse_qs(url.query).get("event_pk") != [native]):
            raise ValueError("Unexpected House of Music event URL")
        session = dict(title=row["title"], hall=row["venue_name"].removeprefix("Дом музыки — "),
                       start=start.isoformat(), url=row["url"])
        if native in sessions and sessions[native] != session:
            raise ValueError("Conflicting House of Music sessions")
        sessions[native] = session
    return dict(updated=generated.isoformat(), sessions=sorted(sessions.values(), key=lambda s: (s["start"], s["hall"])))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = preview_data(json.loads(args.snapshot.read_text(encoding="utf-8")))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    if args.output.suffix == ".json":
        args.output.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        return
    template = Path(__file__).with_name("mmdm_map.html").read_text(encoding="utf-8")
    payload = json.dumps(data, ensure_ascii=False).replace("<", r"\u003c")
    args.output.write_text(template.replace("__PREVIEW_DATA__", payload), encoding="utf-8")


if __name__ == "__main__":
    main()
