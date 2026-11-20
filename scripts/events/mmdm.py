"""Read the House of Music's public listings and change notices."""
import datetime as dt
import re
from html.parser import HTMLParser
from urllib.parse import parse_qs, urlsplit

from collect_moscow import TZ, WINDOW_DAYS, fetch_bytes

ORIGIN = "https://www.mmdm.ru"
MONTHS = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split()
HALLS = {"Камерный зал", "Театральный зал", "Зал имени Е.Ф. Светланова", "Зал имени А. Шнитке"}
FIELDS = {
    "egi_title": "title", "ii_block_title": "title",
    "egi_datetime": "date", "ii_block_date": "date",
    "egi_hall": "hall", "ii_block_hall": "hall",
    "egi_changes_title": "notice", "izmeneniya_item_changes_text_block": "notice",
}


class Cards(HTMLParser):
    def __init__(self, card_class):
        super().__init__()
        self.card_class = card_class
        self.cards = []
        self.depth = 0
        self.field = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()
        if tag == "div":
            if self.depth:
                self.depth += 1
            elif self.card_class in classes:
                self.depth = 1
                self.card = {}
        if self.depth:
            for name in classes:
                if name in FIELDS:
                    key = FIELDS[name]
                    self.field = (key, tag, self.depth)
                    self.card[key] = ""
                    if key == "title":
                        self.card["href"] = attrs.get("href", "")

    def handle_data(self, data):
        if self.field:
            self.card[self.field[0]] += data

    def handle_endtag(self, tag):
        if self.field and self.field[1:] == (tag, self.depth):
            self.field = None
        if tag == "div" and self.depth:
            self.depth -= 1
            if not self.depth:
                self.cards.append({k: " ".join(v.split()) for k, v in self.card.items()})


def read_cards(path, card_class, fetch):
    parser = Cards(card_class)
    html = fetch(ORIGIN + path, "text/html").decode("utf-8")
    parser.feed(html)
    parser.close()
    if parser.depth or not parser.cards:
        raise ValueError("Missing or incomplete MMDM listing")
    return parser.cards


def event_id(card):
    url = urlsplit(card["href"])
    ids = parse_qs(url.query).get("event_pk", [])
    if url.netloc or url.scheme or not url.path.startswith("/event/") or len(ids) != 1 or not re.fullmatch(r"[0-9]+", ids[0]):
        raise ValueError("Missing MMDM event ID")
    return ids[0]


def fetch_mmdm(now, fetch=fetch_bytes):
    listings = read_cards("/afisha/", "event_grid_item", fetch)
    notices = {}
    for card in read_cards("/izmeneniya-v-repertuare/", "izmeneniya_item", fetch):
        if not card.get("notice"):
            raise ValueError("Missing MMDM change text")
        notices.setdefault(event_id(card), []).append(card)

    for card in listings:
        native = event_id(card)
        changes = notices.get(native, [])
        cancelled = any("отмен" in item.get("notice", "").lower() for item in [card, *changes])
        for change in changes:
            if "перенес" in change["notice"].lower():
                card = {**card, "date": change["date"], "hall": change["hall"]}
        day, month, year, weekday, time = card["date"].split()
        start = dt.datetime.combine(dt.date(int(year), MONTHS.index(month) + 1, int(day)), dt.time.fromisoformat(time), TZ)
        if not now < start <= now + dt.timedelta(days=WINDOW_DAYS) or card["hall"] not in HALLS:
            continue
        yield {
            "source_event_id": native, "title": card["title"], "start_at": start.isoformat(),
            "venue_name": "Дом музыки — " + card["hall"], "category": "music",
            "address": "Москва, Космодамианская набережная, 52, стр. 8",
            # Building location from the venue contacts map, shared by these four halls.
            "latitude": 55.733471, "longitude": 37.646559,
            "url": ORIGIN + card["href"], "cancelled": cancelled,
        }
