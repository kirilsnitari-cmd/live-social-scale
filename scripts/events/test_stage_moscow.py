import json
import os
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import MagicMock, patch
from stage_moscow import submit

CONFIG = {
    "MOSCOW_STAGING_APP_URL": "https://stage.example.org",
    "MOSCOW_STAGING_INGEST_SECRET": "staging-secret-" * 4,
}


class StagingSubmissionTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "snapshot.json"
        self.path.write_text(json.dumps({"schema_version": 2, "publishable": False, "events": []}))

    def test_default_submission_only_validates_and_uses_no_database_key(self):
        opener, response = MagicMock(), MagicMock()
        response.read.return_value = b'{"mode":"validate","databaseWrites":0}'
        opener.open.return_value.__enter__.return_value = response
        with patch.dict(os.environ, CONFIG), patch("stage_moscow.urllib.request.build_opener", return_value=opener):
            self.assertEqual(submit(self.path)["databaseWrites"], 0)
        request = opener.open.call_args.args[0]
        self.assertIn("target=moscow-staging", request.full_url)
        self.assertIn("mode=validate", request.full_url)
        self.assertNotIn("SUPABASE", str(request.headers))

    def test_legacy_artifact_and_bad_origins_fail_before_network(self):
        for data, origin in [([], CONFIG["MOSCOW_STAGING_APP_URL"]), ({}, CONFIG["MOSCOW_STAGING_APP_URL"]),
                             ({"schema_version": 2, "publishable": False}, "https://stage.example.org/wrong-path")]:
            self.path.write_text(json.dumps(data))
            with patch.dict(os.environ, {**CONFIG, "MOSCOW_STAGING_APP_URL": origin}), patch("stage_moscow.urllib.request.build_opener") as opener:
                with self.assertRaises(ValueError):
                    submit(self.path)
                opener.assert_not_called()

    def test_missing_secret_cannot_submit(self):
        with patch.dict(os.environ, {**CONFIG, "MOSCOW_STAGING_INGEST_SECRET": ""}), patch("stage_moscow.urllib.request.build_opener") as opener:
            with self.assertRaises(ValueError):
                submit(self.path)
            opener.assert_not_called()

    def test_server_errors_do_not_echo_urls_or_secrets(self):
        opener = MagicMock()
        opener.open.side_effect = urllib.error.HTTPError("https://stage.example.org/?secret=PRIVATE", 403, "PRIVATE", {}, None)
        with patch.dict(os.environ, CONFIG), patch("stage_moscow.urllib.request.build_opener", return_value=opener):
            with self.assertRaises(ValueError) as error:
                submit(self.path)
        self.assertNotIn("PRIVATE", str(error.exception))
        self.assertIn("403", str(error.exception))


if __name__ == "__main__":
    unittest.main()
