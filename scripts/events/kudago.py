"""KudaGo Moscow review adapter; reuse permission must be confirmed before enabling."""
import datetime as dt
import math
import urllib.parse
from collect_moscow import fetch_json, WINDOW_DAYS

API = "https://kudago.com/public-api/v1.4/events/"
CATEGORY_MAP = {
    "theater": "theater", "concert": "music", "exhibition": "arts",
    "festival": "arts", "education": "education", "sport": "sports",
    "party": "community", "cinema": "cinema", "stand-up": "arts",
}


def timestamp(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError("Expected a finite Unix timestamp")
    return dt.datetime.fromtimestamp(value, dt.timezone.utc).isoformat()


def adapt_event(event):
    """No guessed occurrence identities: ambiguous multi-date records need review."""
    if not isinstance(event, dict):
        return [None]
    native = event.get("id")
    place = event.get("place")
    title = event.get("title")
    if not isinstance(place, dict) or not isinstance(title, str):
        return [None]
    coords, dates = place.get("coords"), event.get("dates")
    if not isinstance(coords, dict) or not isinstance(dates, list) or not dates:
        return [None]
    # KudaGo's native id identifies the listing. If multiple occurrences have no
    # provider-owned id, time/index-based keys would fork on edits or reordering.
    # Quarantine those listings until their identity contract is verified.
    if len(dates) > 1 and any(not isinstance(d, dict) or d.get("id") is None for d in dates):
        return [None]
    tags = event.get("categories")
    tags = tags if isinstance(tags, list) else []
    category = next((CATEGORY_MAP[t] for t in tags if isinstance(t, str) and t in CATEGORY_MAP), "other")
    lowered = title.lower()
    if "падел" in lowered or "padel" in lowered:
        category = "padel"
    elif "теннис" in lowered or "tennis" in lowered:
        category = "tennis"
    rows = []
    for occurrence in dates:
        if not isinstance(occurrence, dict):
            rows.append(None)
            continue
        try:
            start = timestamp(occurrence.get("start"))
            end = timestamp(occurrence["end"]) if occurrence.get("end") is not None else None
        except (ValueError, TypeError, OverflowError, OSError):
            rows.append(None)
            continue
        rows.append({
            "source_event_id": native,
            "occurrence_id": occurrence.get("id"),
            "title": title, "address": place.get("address"),
            "venue_name": place.get("title"), "url": event.get("site_url"),
            "start_at": start, "end_at": end,
            "latitude": coords.get("lat"), "longitude": coords.get("lon"),
            "category": category, "description": event.get("description") or "",
            # Cancellation/update fields are not assumed: verify the live API
            # contract before adding a source-specific lifecycle mapping.
        })
    return rows


def fetch_kudago(days=WINDOW_DAYS, max_pages=5, *, now=None, fetch=fetch_json):
    now = now or dt.datetime.now(dt.timezone.utc)
    params = {
        "location": "msk", "lang": "ru", "page_size": 100,
        "fields": "id,title,description,dates,place,categories,site_url",
        "expand": "place,dates", "text_format": "plain",
        "actual_since": int(now.timestamp()),
        "actual_until": int((now + dt.timedelta(days=days)).timestamp()),
    }
    if max_pages < 1:
        raise ValueError("At least one page is required")
    for page in range(1, max_pages + 1):
        params["page"] = page
        payload = fetch(API + "?" + urllib.parse.urlencode(params))
        if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
            raise ValueError("Unexpected KudaGo API response")
        if len(payload["results"]) > 100:
            raise ValueError("Unexpected KudaGo page size")
        for event in payload["results"]:
            yield from adapt_event(event)
        next_url = payload.get("next")
        if next_url is None:
            return
        if not isinstance(next_url, str):
            raise ValueError("Invalid KudaGo pagination")
        # Do not follow provider-controlled URLs; request the next numbered page
        # at the fixed API endpoint and reject inconsistent pagination.
        parsed = urllib.parse.urlsplit(next_url)
        query = urllib.parse.parse_qs(parsed.query)
        if (parsed.scheme != "https" or parsed.netloc != "kudago.com"
                or parsed.path != "/public-api/v1.4/events/"
                or query.get("page") != [str(page + 1)]):
            raise ValueError("Unexpected KudaGo next page")
        if page == max_pages:
            raise ValueError("KudaGo page limit reached; snapshot is incomplete")
