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


## Phase 2: existing Live Social integration (implementation added, NOT enabled)
The app already has `external_events`, `useCityExternalEvents` and map marker rendering. Do not create a duplicate table or merge external events into user-created events.

`scripts/events/publish_moscow.py` is an opt-in REST publisher to the existing table, and the GitHub Action invokes it only when repository variable `MOSCOW_PUBLISH_ENABLED=true`.

Required GitHub settings (configure only after staging verification):
- Repository variable `KUDAGO_ENABLED=true` **only after confirming lawful reuse of the KudaGo API**.
- Repository secret `MOSCOW_EVENT_FEEDS` (optional, JSON list of approved HTTPS feeds).
- Repository secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server-only, never VITE_ variables).
- Repository variable `MOSCOW_PUBLISH_ENABLED=true` only after validating write policies, DB constraints and first dry run.

**Pre-deployment blockers:** Verify KudaGo API fields and pagination against live responses; check Moscow city scope and category rendering; confirm `external_events` source/id constraints, ingestion policies and existing cross-source deduplication; test with a staging Supabase project and production-equivalent RLS; run GitHub Actions tests. Current script does not cancel removed events or merge cross-source duplicates and does not yet implement Timepad/tennis-specific sources. Do not enable publishing until these checks pass. Existing importer must remain authoritative for any existing source.

**Operational safety:** Empty feeds must not remove data. Import does not create user events, RSVPs, chats or notifications. Secret-based writes should be audited and restricted to approved workflows.
