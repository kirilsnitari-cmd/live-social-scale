#!/usr/bin/env python3
"""Submit an explicit review snapshot to the isolated staging capability."""
import argparse
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from collect_moscow import SameHostRedirect, https_url

MAX_BODY_BYTES = 2 * 1024 * 1024


def submit(snapshot_path, mode="validate"):
    if mode not in {"validate", "review", "map"}:
        raise ValueError("Unknown staging mode")
    base = https_url(os.getenv("MOSCOW_STAGING_APP_URL"))
    if base.path not in ("", "/") or base.query or base.fragment:
        raise ValueError("MOSCOW_STAGING_APP_URL must be an HTTPS origin")
    secret = os.getenv("MOSCOW_STAGING_INGEST_SECRET", "")
    if len(secret) < 32:
        raise ValueError("Configure a separate staging ingestion secret (at least 32 characters)")
    body = Path(snapshot_path).read_bytes()
    if len(body) > MAX_BODY_BYTES:
        raise ValueError("Staging snapshot exceeds body limit")
    # Fail locally on a legacy array; the server performs authoritative validation.
    snapshot = json.loads(body)
    if not isinstance(snapshot, dict) or snapshot.get("schema_version") != 2 or snapshot.get("publishable") is not False:
        raise ValueError("Expected a collection-only v2 snapshot")
    url = urllib.parse.urlunsplit((base.scheme, base.netloc, "/api/public/ingest-external-events",
                                  urllib.parse.urlencode({"target": "moscow-staging", "mode": mode}), ""))
    request = urllib.request.Request(url, data=body, method="POST", headers={
        "Authorization": "Bearer " + secret, "Content-Type": "application/json",
        "User-Agent": "LiveSocialStagingReview/0.1",
    })
    try:
        with urllib.request.build_opener(SameHostRedirect()).open(request, timeout=180) as response:
            data = response.read(MAX_BODY_BYTES + 1)
            if len(data) > MAX_BODY_BYTES:
                raise ValueError("Staging response exceeds body limit")
            return json.loads(data)
    except urllib.error.HTTPError as error:
        # Never print request headers, signed URLs or an untrusted response body.
        raise ValueError(f"Staging request rejected (HTTP {error.code}); inspect the staging audit") from None
    except urllib.error.URLError:
        raise ValueError("Staging connection failed") from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", default="data/moscow-events.pending.json")
    parser.add_argument("--mode", choices=["validate", "review", "map"], default="validate")
    args = parser.parse_args()
    try:
        result = submit(args.snapshot, args.mode)
    except (ValueError, OSError):
        print("Staging request failed. Check configuration, snapshot validity and staging audit.")
        return 1
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
