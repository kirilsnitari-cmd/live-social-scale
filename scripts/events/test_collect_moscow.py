import datetime as dt
import unittest
from unittest.mock import patch
from collect_moscow import normalize

class NormalizeTests(unittest.TestCase):
    def test_valid_tennis(self):
        event = {"title": "Турнир", "address": "Москва", "url": "https://example.org/e",
                 "start_at": (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=2)).isoformat(),
                 "latitude": 55.75, "longitude": 37.61, "category": "tennis"}
        result = normalize(event, "test")
        self.assertEqual(result["category"], "tennis")
        self.assertEqual(result["source"], "test")
    def test_stable_id(self):
        from collect_moscow import normalize
        event = {"title": "A", "address": "Moscow", "url": "https://example.org/a", "start_at": "2099-01-01T10:00:00+03:00", "latitude": 55.7, "longitude": 37.6}
        self.assertEqual(normalize(event, "kudago")["external_id"], normalize(event, "kudago")["external_id"])

    def test_publisher_empty_batch_does_not_write(self):
        from unittest.mock import patch
        from publish_moscow import publish
        with patch("publish_moscow.request") as request:
            publish([])
            request.assert_not_called()

    def test_publisher_rejects_unknown_source(self):
        from unittest.mock import patch
        from publish_moscow import publish
        event = normalize({"title": "Test", "address": "Moscow", "url": "https://example.org/e", "start_at": "2099-01-01T10:00:00+03:00", "latitude": 55.7, "longitude": 37.6}, "unknown")
        with patch("publish_moscow.request") as request:
            with self.assertRaises(ValueError):
                publish([event])
            request.assert_not_called()

    def test_publisher_rejects_pending_review(self):
        from publish_moscow import publish
        event = normalize({"title": "Test", "address": "Moscow", "url": "https://example.org/e", "start_at": "2099-01-01T10:00:00+03:00", "latitude": 55.7, "longitude": 37.6}, "kudago")
        with patch("publish_moscow.request") as request:
            with self.assertRaises(ValueError):
                publish([event])
            request.assert_not_called()

    def test_mixed_batch_never_partially_publishes(self):
        from publish_moscow import publish
        event = normalize({"title": "Test", "address": "Moscow", "url": "https://example.org/e", "start_at": "2099-01-01T10:00:00+03:00", "latitude": 55.7, "longitude": 37.6}, "kudago")
        approved = dict(event, import_status="approved")
        with patch("publish_moscow.request") as request:
            with self.assertRaises(ValueError):
                publish([approved, event])
            request.assert_not_called()

    def test_missing_coordinates(self):
        self.assertIsNone(normalize({"title": "Test"}, "test"))
    def test_expired(self):
        self.assertIsNone(normalize({"title": "Old", "address": "Moscow",
            "url": "https://example.org", "start_at": "2020-01-01T12:00:00+03:00",
            "latitude": 55.75, "longitude": 37.61}, "test"))

if __name__ == "__main__":
    unittest.main()
