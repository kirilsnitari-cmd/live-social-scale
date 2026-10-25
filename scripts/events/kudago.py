"""KudaGo Moscow events adapter. Enable only after confirming API reuse rights."""
import datetime as dt
import json
import urllib.parse
import urllib.request

API = "https://kudago.com/public-api/v1.4/events/"
CATEGORY_MAP = {
    "theater": "theater", "concert": "music", "exhibition": "arts",
    "festival": "arts", "education": "education", "sport": "sports",
    "party": "community", "cinema": "cinema", "stand-up": "arts",
}

def fetch_kudago(days=30, max_pages=5):
    now = dt.datetime.now(dt.timezone.utc)
    params = {
        "location": "msk", "lang": "ru", "page_size": 100,
        "fields": "id,title,description,dates,place,categories,site_url",
        "expand": "place,dates", "text_format": "plain",
        "actual_since": int(now.timestamp()),
        "actual_until": int((now + dt.timedelta(days=days)).timestamp()),
    }
    for page in range(1, max_pages + 1):
        params["page"] = page
        url = API + "?" + urllib.parse.urlencode(params)
        request = urllib.request.Request(url, headers={"User-Agent": "LiveSocialEventImporter/0.1"})
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = json.load(response)
        if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
            raise ValueError("Unexpected KudaGo API response")
        for event in payload["results"]:
            if not isinstance(event, dict):
                continue
            place = event.get("place") or {}
            if not isinstance(place, dict):
                continue
            coords = place.get("coords") or {}
            if not isinstance(coords, dict):
                continue
            address = place.get("address") or ""
            if not (coords.get("lat") is not None and coords.get("lon") is not None and address):
                continue
            tags = event.get("categories") or []
            if not isinstance(tags, list):
                tags = []
            category = next((CATEGORY_MAP[t] for t in tags if t in CATEGORY_MAP), "other")
            title = (event.get("title") or "").lower()
            if "падел" in title or "padel" in title:
                category = "padel"
            elif "теннис" in title or "tennis" in title:
                category = "tennis"
            dates = event.get("dates") or []
            if not isinstance(dates, list):
                continue
            for occurrence in dates:
                if not isinstance(occurrence, dict):
                    continue
                start = occurrence.get("start")
                if not isinstance(start, (int, float)) or start <= now.timestamp():
                    continue
                yield {
                    "title": event.get("title"), "address": address,
                    "url": event.get("site_url"),
                    "start_at": dt.datetime.fromtimestamp(start, dt.timezone.utc).isoformat(),
                    "latitude": coords["lat"], "longitude": coords["lon"],
                    "category": category, "description": event.get("description") or "",
                }
        if not payload.get("next"):
            break
