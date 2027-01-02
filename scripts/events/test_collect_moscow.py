import datetime as dt
import json
import os
import subprocess
import sys
import tempfile
import unittest
import urllib.request
from pathlib import Path
from unittest.mock import patch, MagicMock

from collect_moscow import (
    MAX_BYTES, MAX_EVENTS, TZ, SameHostRedirect, collect_source,
    configured_feeds, cross_source_duplicate_candidates, fetch_json, https_url, main, normalize,
)
from kudago import API, adapt_event, fetch_kudago

NOW = dt.datetime(2026, 10, 27, 12, tzinfo=TZ)


def raw(**overrides):
    return dict({
        "source_event_id": "event-1", "title": "Теннисный турнир",
        "address": "Москва, спортивный клуб", "url": "https://example.org/e?id=1",
        "start_at": "2026-10-28T15:00:00+03:00",
        "latitude": 55.75, "longitude": 37.61, "category": "tennis",
    }, **overrides)


def provider(**overrides):
    return dict({
        "id": 42, "title": "Теннисный турнир", "description": "Public listing",
        "site_url": "https://kudago.com/msk/event/tennis/",
        "place": {"title": "Клуб", "address": "Москва", "coords": {"lat": 55.75, "lon": 37.61}},
        "categories": ["sport"],
        "dates": [{"start": 1793188800, "end": 1793196000}],
    }, **overrides)


class NormalizeTests(unittest.TestCase):
    def norm(self, event=None, source="approved_feed"):
        return normalize(event if event is not None else raw(), source, now=NOW)

    def test_valid_event_is_review_only_and_coordinates_unverified(self):
        event = self.norm()
        self.assertEqual(event["category"], "tennis")
        self.assertEqual(event["import_status"], "pending_review")
        self.assertEqual(event["coord_precision"], "unknown")
        self.assertEqual(event["source_event_id"], "event-1")

    def test_reschedule_title_and_url_edits_preserve_identity(self):
        original = self.norm()
        edited = self.norm(raw(start_at="2026-10-29T17:00:00+03:00", title="Новое название", url="https://example.org/new"))
        self.assertEqual(original["external_id"], edited["external_id"])

    def test_distinct_query_identified_events_stay_distinct(self):
        a, b = self.norm(), self.norm(raw(source_event_id="event-2", url="https://example.org/e?id=2"))
        self.assertNotEqual(a["external_id"], b["external_id"])
        self.assertEqual(b["url"], "https://example.org/e?id=2")

    def test_source_and_occurrence_are_part_of_identity(self):
        self.assertNotEqual(self.norm()["external_id"], self.norm(source="another")["external_id"])
        self.assertNotEqual(self.norm(raw(occurrence_id="a"))["external_id"], self.norm(raw(occurrence_id="b"))["external_id"])

    def test_timezone_equivalent_instants(self):
        self.assertEqual(self.norm()["start_at"], self.norm(raw(start_at="2026-10-28T12:00:00Z"))["start_at"])

    def test_cancellation_end_and_update_time_preserved(self):
        result = self.norm(raw(cancelled=True, end_at="2026-10-28T17:00:00+03:00", source_updated_at="2026-10-27T08:00:00Z"))
        self.assertTrue(result["cancelled"])
        self.assertEqual(result["end_at"], "2026-10-28T17:00:00+03:00")
        self.assertEqual(result["source_updated_at"], "2026-10-27T11:00:00+03:00")

    def test_ongoing_event_preserved(self):
        self.assertIsNotNone(self.norm(raw(start_at="2026-10-27T11:00:00+03:00", end_at="2026-10-27T13:00:00+03:00")))

    def test_invalid_fields_rejected(self):
        cases = [
            {"source_event_id": None}, {"source_event_id": True}, {"occurrence_id": ""},
            {"title": 42}, {"title": "?"}, {"address": []},
            {"start_at": "2026-10-28T12:00:00"},
            {"start_at": "2026-10-26T12:00:00Z"},
            {"start_at": "2099-01-01T12:00:00Z"},
            {"end_at": "2026-10-27T12:00:00Z"}, {"cancelled": "false"},
            {"latitude": float("nan")}, {"latitude": float("inf")},
            {"latitude": True}, {"longitude": 200}, {"latitude": None},
            {"source_updated_at": "yesterday"}, {"url": "https://"},
            {"url": "http://example.org/e"}, {"url": "https://user:password@example.org/e"},
        ]
        for changes in cases:
            with self.subTest(changes=changes):
                self.assertIsNone(self.norm(raw(**changes)))

    def test_unknown_category_falls_back(self):
        self.assertEqual(self.norm(raw(category="unmapped"))["category"], "other")


class SnapshotTests(unittest.TestCase):

    def test_cross_source_exact_matches_are_review_candidates_not_merged(self):
        first = normalize(raw(), "feed_a", now=NOW)
        second = normalize(raw(title="  ТЕННИСНЫЙ   ТУРНИР "), "feed_b", now=NOW)
        candidates = cross_source_duplicate_candidates([first, second])
        self.assertEqual(len(candidates), 1)
        self.assertEqual(candidates[0]["sources"], ["feed_a", "feed_b"])
        self.assertEqual(len(candidates[0]["external_ids"]), 2)

    def test_same_source_rows_are_not_cross_source_candidates(self):
        first = normalize(raw(), "feed_a", now=NOW)
        second = normalize(raw(source_event_id="event-2"), "feed_a", now=NOW)
        self.assertEqual(cross_source_duplicate_candidates([first, second]), [])

    def test_different_time_or_address_is_not_flagged(self):
        first = normalize(raw(), "feed_a", now=NOW)
        later = normalize(raw(start_at="2026-10-29T15:00:00+03:00"), "feed_b", now=NOW)
        elsewhere = normalize(raw(address="Москва, другой клуб"), "feed_c", now=NOW)
        self.assertEqual(cross_source_duplicate_candidates([first, later, elsewhere]), [])

    def test_identical_duplicates_collapse(self):
        events, report = collect_source("feed", lambda: [raw(), raw()], NOW)
        self.assertEqual(len(events), 1)
        self.assertEqual(report["deduplicated"], 1)
        self.assertTrue(report["complete"])

    def test_conflicting_identity_is_incomplete(self):
        _, report = collect_source("feed", lambda: [raw(), raw(title="Different title")], NOW)
        self.assertFalse(report["complete"])
        self.assertEqual(report["status"], "failed")

    def test_malformed_rows_make_snapshot_partial(self):
        events, report = collect_source("feed", lambda: [raw(), {}], NOW)
        self.assertEqual(len(events), 1)
        self.assertEqual(report["rejected"], 1)
        self.assertEqual(report["status"], "partial")
        self.assertFalse(report["complete"])

    def test_failed_source_does_not_discard_other_source(self):
        def failure():
            raise ValueError("https://secret.example.org/token?secret=PRIVATE")
        a, failed = collect_source("bad", failure, NOW)
        b, healthy = collect_source("good", lambda: [raw()], NOW)
        self.assertEqual(a, [])
        self.assertEqual(len(b), 1)
        self.assertEqual(healthy["status"], "ok")
        self.assertNotIn("PRIVATE", json.dumps(failed))

    def test_empty_success_distinct_from_failure(self):
        events, report = collect_source("feed", lambda: [], NOW)
        self.assertEqual(events, [])
        self.assertTrue(report["complete"])
        self.assertTrue(report["empty"])

    def test_event_limit_is_not_silently_truncated(self):
        with patch("collect_moscow.MAX_EVENTS", 1):
            _, report = collect_source("feed", lambda: [raw(), raw(source_event_id="event-2")], NOW)
        self.assertFalse(report["complete"])
        self.assertEqual(report["status"], "failed")

    def test_invalid_config(self):
        for config in ["{}", '[{"name":"kudago","url":"https://example.org"}]', '[{"name":"feed","url":"https://example.org"},{"name":"feed","url":"https://example.org"}]']:
            with self.subTest(config=config), self.assertRaises(ValueError):
                configured_feeds(config)

    def test_artifact_exists_on_failure_and_sources_are_isolated(self):
        feeds = json.dumps([{"name": "bad", "url": "https://bad.example.org/feed"}, {"name": "good", "url": "https://good.example.org/feed"}])
        future = (dt.datetime.now(TZ) + dt.timedelta(days=1)).isoformat()
        def fetch(url):
            if "bad.example.org" in url:
                raise OSError("do not log credentials")
            return [raw(start_at=future)]
        with tempfile.TemporaryDirectory() as directory:
            previous = os.getcwd()
            try:
                os.chdir(directory)
                with patch.dict(os.environ, {"MOSCOW_EVENT_FEEDS": feeds, "KUDAGO_ENABLED": "false"}), patch("collect_moscow.fetch_json", side_effect=fetch):
                    self.assertEqual(main(), 1)
                snapshot = json.loads(Path("data/moscow-events.pending.json").read_text())
            finally:
                os.chdir(previous)
        self.assertEqual(snapshot["schema_version"], 2)
        self.assertFalse(snapshot["publishable"])
        self.assertEqual(len(snapshot["events"]), 1)
        self.assertEqual([s["status"] for s in snapshot["sources"]], ["failed", "ok"])

    def test_snapshot_includes_cross_source_candidates_without_merging_events(self):
        feeds = json.dumps([
            {"name": "feed_a", "url": "https://a.example.org/feed"},
            {"name": "feed_b", "url": "https://b.example.org/feed"},
        ])
        future = (dt.datetime.now(TZ) + dt.timedelta(days=1)).isoformat()
        event_a = raw(source_event_id="a-1", start_at=future)
        event_b = raw(source_event_id="b-9", title=" ТЕННИСНЫЙ   ТУРНИР ", start_at=future)
        def fetch(url):
            return [event_a] if "a.example.org" in url else [event_b]
        with tempfile.TemporaryDirectory() as directory:
            previous = os.getcwd()
            try:
                os.chdir(directory)
                with patch.dict(os.environ, {"MOSCOW_EVENT_FEEDS": feeds, "KUDAGO_ENABLED": "false", "MMDM_ENABLED": "false"}), patch("collect_moscow.fetch_json", side_effect=fetch):
                    self.assertEqual(main(), 0)
                snapshot = json.loads(Path("data/moscow-events.pending.json").read_text())
            finally:
                os.chdir(previous)
        self.assertFalse(snapshot["publishable"])
        self.assertEqual(len(snapshot["events"]), 2)
        self.assertEqual(len(snapshot["cross_source_duplicate_candidates"]), 1)
        candidate = snapshot["cross_source_duplicate_candidates"][0]
        self.assertEqual(candidate["sources"], ["feed_a", "feed_b"])
        self.assertEqual(len(candidate["external_ids"]), 2)
        self.assertEqual({event["source_event_id"] for event in snapshot["events"]}, {"a-1", "b-9"})

    def test_no_config_creates_empty_review_artifact(self):
        with tempfile.TemporaryDirectory() as directory:
            previous = os.getcwd()
            try:
                os.chdir(directory)
                with patch.dict(os.environ, {"MOSCOW_EVENT_FEEDS": "", "KUDAGO_ENABLED": "false"}):
                    self.assertEqual(main(), 0)
                snapshot = json.loads(Path("data/moscow-events.pending.json").read_text())
                self.assertEqual(snapshot["events"], [])
                self.assertFalse(snapshot["publishable"])
            finally:
                os.chdir(previous)


class TransportTests(unittest.TestCase):
    def test_url_validation(self):
        self.assertEqual(https_url("https://example.org/e?id=1").query, "id=1")
        for url in ["https://", "https://localhost/e", "https://127.0.0.1/e", "https://10.0.0.1/e", "https://example.org:8080/e", "https://example.org/white space"]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                https_url(url)

    def test_cross_host_redirect_rejected(self):
        request = urllib.request.Request("https://approved.example.org/feed")
        with self.assertRaises(ValueError):
            SameHostRedirect().redirect_request(request, None, 302, "", {}, "https://other.example.org/feed")

    def test_size_limit(self):
        response = MagicMock()
        response.read.return_value = b"x" * (MAX_BYTES + 1)
        opener = MagicMock()
        opener.open.return_value.__enter__.return_value = response
        with patch("collect_moscow.urllib.request.build_opener", return_value=opener), self.assertRaises(ValueError):
            fetch_json("https://approved.example.org/feed")


class KudaGoTests(unittest.TestCase):
    def test_native_identity_end_and_venue_preserved(self):
        rows = adapt_event(provider())
        self.assertEqual(rows[0]["source_event_id"], 42)
        self.assertIsNotNone(rows[0]["end_at"])
        self.assertEqual(rows[0]["venue_name"], "Клуб")
        self.assertEqual(rows[0]["category"], "tennis")

    def test_ambiguous_occurrences_quarantined(self):
        self.assertEqual(adapt_event(provider(dates=[{"start": 1793188800}, {"start": 1793275200}])), [None])

    def test_native_occurrence_identity_survives_reordering(self):
        dates = [{"id": "a", "start": 1793188800}, {"id": "b", "start": 1793275200}]
        a = {e["occurrence_id"]: e["external_id"] for e in [normalize(r, "kudago", now=NOW) for r in adapt_event(provider(dates=dates))]}
        b = {e["occurrence_id"]: e["external_id"] for e in [normalize(r, "kudago", now=NOW) for r in adapt_event(provider(dates=list(reversed(dates))))]}
        self.assertEqual(a, b)
        self.assertEqual(len(set(a.values())), 2)

    def test_bad_provider_fields_do_not_crash_adapter(self):
        for event in [None, provider(title=42), provider(place=None), provider(dates=[{"start": float("inf")}]), provider(categories=[{}])]:
            with self.subTest(event=event):
                rows = adapt_event(event)
                self.assertIsInstance(rows, list)

    def test_pagination_completes(self):
        fetch = MagicMock(side_effect=[{"results": [provider()], "next": API + "?page=2"}, {"results": [], "next": None}])
        self.assertEqual(len(list(fetch_kudago(now=NOW, fetch=fetch))), 1)
        self.assertEqual(fetch.call_count, 2)
        self.assertIn("location=msk", fetch.call_args.args[0])

    def test_truncated_pagination_is_failure(self):
        fetch = lambda url: {"results": [provider()], "next": API + "?page=2"}
        _, report = collect_source("kudago", lambda: fetch_kudago(now=NOW, max_pages=1, fetch=fetch), NOW)
        self.assertFalse(report["complete"])
        self.assertEqual(report["status"], "failed")

    def test_foreign_next_link_rejected(self):
        fetch = lambda url: {"results": [], "next": "https://untrusted.example.org/?page=2"}
        with self.assertRaises(ValueError):
            list(fetch_kudago(now=NOW, fetch=fetch))

    def test_bad_response_schema_rejected(self):
        with self.assertRaises(ValueError):
            list(fetch_kudago(now=NOW, fetch=lambda url: {"results": {}}))


class PublicationTests(unittest.TestCase):
    def test_direct_writer_cannot_publish_even_approved_events(self):
        from publish_moscow import publish
        with self.assertRaisesRegex(ValueError, "disabled"):
            publish([dict(normalize(raw(), "kudago", now=NOW), import_status="approved")])

    def test_empty_batch_is_noop(self):
        from publish_moscow import publish
        publish([])

    def test_legacy_enable_flag_fails_closed(self):
        script = Path(__file__).with_name("publish_moscow.py")
        result = subprocess.run([sys.executable, str(script)], env={**os.environ, "MOSCOW_PUBLISH_ENABLED": "true"}, capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("disabled", result.stderr)


if __name__ == "__main__":
    unittest.main()
