#!/usr/bin/env python3
"""Legacy direct publisher retired pending reviewed shared ingestion integration.

Deliberately cannot write to external_events, even when an old workflow,
repository variable or manual invocation enables publication.
"""
import os


def publish(events):
    if not events:
        print("No events; no database writes")
        return
    raise ValueError("Direct publication is disabled. Shared ingestion integration and staging verification are required.")


if __name__ == "__main__":
    if os.getenv("MOSCOW_PUBLISH_ENABLED", "").lower() == "true":
        raise SystemExit("Direct publication is disabled; MOSCOW_PUBLISH_ENABLED must remain false.")
    print("Publishing disabled")
