import datetime as dt
import unittest

from collect_moscow import TZ, collect_source
from mmdm import fetch_mmdm

NOW = dt.datetime(2026, 11, 20, tzinfo=TZ)
LIST = """<div class="event_grid_item"><a class="egi_title" href="/event/a?event_pk=17">Концерт</a>
<div class="egi_datetime">21 ноября 2026 Сб 19:00</div><div class="egi_hall">Камерный зал</div></div>"""
CHANGE = """<div class="izmeneniya_item"><a class="ii_block_title" href="/event/a?event_pk=17">Концерт</a>
<div class="ii_block_date">28 ноября 2026 Сб 20:00</div><div class="ii_block_hall">Камерный зал</div>
<div class="izmeneniya_item_changes_text_block"><p><a href="/event/a?event_pk=3">мероприятие перенесено</a></p></div></div>"""


class MmdmTests(unittest.TestCase):
    def collect(self, changes, listings=LIST):
        def fetch(url, accept):
            return (listings if url.endswith("/afisha/") else changes).encode()
        return collect_source("mmdm", lambda: fetch_mmdm(NOW, fetch), NOW)

    def test_move_uses_header_id_and_replay_is_stable(self):
        rows, report = self.collect(CHANGE, LIST * 2)
        self.assertEqual(report["deduplicated"], 1)
        self.assertEqual(rows[0]["source_event_id"], "17")
        self.assertEqual(rows[0]["start_at"], "2026-11-28T20:00:00+03:00")
        self.assertEqual(rows, self.collect(CHANGE)[0])

    def test_cancellation_preserves_identity(self):
        rows, _ = self.collect(CHANGE.replace("перенесено", "отменено"))
        self.assertTrue(rows[0]["cancelled"])
        self.assertEqual(rows[0]["external_id"], self.collect(CHANGE)[0][0]["external_id"])

    def test_unreadable_notices_fail_collection(self):
        rows, report = self.collect("<html></html>")
        self.assertEqual((rows, report["status"]), ([], "failed"))
