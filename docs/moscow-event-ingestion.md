# Moscow Event Ingestion (Phase 1)
This is a safe **staging pipeline**, not a live map integration.

- Runs daily at 04:00 Europe/Moscow via GitHub Actions (01:00 UTC).
- Reads only explicitly authorized HTTPS JSON feeds, supplied via repository secret `MOSCOW_EVENT_FEEDS`.
- Expected secret format: `[{"name":"approved-source","url":"https://example.org/events.json"}]`.
- Each feed must return an array of events with `title`, `start_at` (ISO 8601 with timezone), `address`, `latitude`, `longitude`, `url`, and optional `category`, `description`.
- Validates future dates, geographic bounding box, URLs and categories; deduplicates by source + canonical URL + start time.
- Outputs a downloadable GitHub Actions artifact, **not** production DB writes.
- All events are `pending_review`; nothing is automatically published. This prevents unverified pins.
- If no feeds are configured, the job yields an empty staging file. No fake events are generated.

Next phases: select lawful official APIs/feeds (including padel and tennis), add per-source adapters, resolve geocoding safely, integrate with existing event schema with idempotent upsert and provenance, ensure imported events do not count as user-created or auto-joinable events, add expiry and cancellation handling, and only then enable map discovery. Avoid bypassing access controls, rate limits or site terms.


## Product decision: automatic publishing (approved 2026-10-25)
Once a source is authorized and the database integration has been reviewed and deployed, **valid events should be published automatically** without manual approval. The existing staging collector remains non-publishing until that integration is implemented.

Publication gates:
- Trust only explicitly configured sources with permitted access; do not treat arbitrary user-submitted feeds as trusted.
- Require a future timezone-aware start time, usable venue/address and validated coordinates.
- Keep imported events separate from user-created meetings; do not create fake attendees, invitations, chat rooms, or RSVPs.
- Persist stable external IDs and source links, use idempotent upserts, and never overwrite user-owned events.
- Track last-seen, cancellation, changes and expiry; hide events that are past or cancelled.
- Use a database service role only in server-side automation secrets, never in the browser or public repository.
- Log import counts and errors, and alert on empty/unusually large runs before destructive changes.
- Map should read published events from the database; redeploy is not needed for each refresh.
