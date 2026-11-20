import unittest

from mmdm_map import preview_data


class VenuePreviewTests(unittest.TestCase):
    def test_filter_at_snapshot_boundary_and_validate_organizer_links(self):
        row = {
            "source": "mmdm", "source_event_id": "7", "cancelled": False,
            "url": "https://www.mmdm.ru/event/concert?event_pk=7",
            "start_at": "2026-11-21T15:00:00+03:00", "title": "Концерт",
            "venue_name": "Дом музыки — Камерный зал",
        }
        snapshot = {
            "schema_version": 2, "city": "Moscow", "generated_at": "2026-11-20T13:00:00+03:00",
            "sources": [{"source": "mmdm", "status": "ok"}],
            "events": [row, row, dict(row, cancelled=True, source_event_id="8"),
                       dict(row, start_at="2026-11-20T13:00:00+03:00")],
        }
        sessions = preview_data(snapshot)["sessions"]
        self.assertEqual([s["hall"] for s in sessions], ["Камерный зал"])
        row["url"] = "https://example.org/event/concert?event_pk=7"
        with self.assertRaises(ValueError):
            preview_data(snapshot)
