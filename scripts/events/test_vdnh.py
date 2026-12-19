import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import vdnh


class VdnhTransportFailureTests(unittest.TestCase):
    def test_listing_timeout_writes_explicit_incomplete_artifact(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "moscow-vdnh-events.json"
            with patch.object(vdnh, "TARGET", target), \
                 patch.object(vdnh, "fetch_bytes", side_effect=TimeoutError("upstream timeout")) as fetch, \
                 patch.object(vdnh.time, "sleep"):
                self.assertEqual(vdnh.main(), 0)

            self.assertEqual(fetch.call_count, 3)
            artifact = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(artifact["status"], "unavailable")
            self.assertFalse(artifact["complete"])
            self.assertEqual(artifact["events"], [])
            self.assertIn("bounded retries", artifact["error"])

    def test_invalid_payload_is_not_misreported_as_transport_outage(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "moscow-vdnh-events.json"
            with patch.object(vdnh, "TARGET", target), \
                 patch.object(vdnh, "fetch_bytes", return_value=b"<html></html>"):
                with self.assertRaises(json.JSONDecodeError):
                    vdnh.main()
            self.assertFalse(target.exists())


if __name__ == "__main__":
    unittest.main()
