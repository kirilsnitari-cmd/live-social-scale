# Moscow event ingestion — collection-only beta

## Current boundary

The workflow collects review snapshots at 04:00 Europe/Moscow (01:00 UTC).
It does not publish to the map, call the production ingestion endpoint, or receive
database credentials. A scheduled workflow must be present on the default
branch before GitHub's daily schedule can run. A draft PR's successful unit-test
check is not evidence of a successful scheduled collection.

The legacy direct REST writer in `scripts/events/publish_moscow.py` is retired.
It refuses every nonempty batch, including rows labelled approved.
`MOSCOW_PUBLISH_ENABLED=true` cannot activate it and must remain disabled.
The approved product direction remains automatic publication from authorized,
verified sources after the shared database integration passes staging. This
collection phase does not introduce permanent per-event manual approval.

## Authorized sources only

- `MOSCOW_EVENT_FEEDS`: optional repository secret containing explicitly approved
  HTTPS JSON feeds, e.g.
  `[{"name":"approved_source","url":"https://example.org/events.json"}]`.
- Names must be unique lowercase source identifiers. `kudago` is reserved for its
  adapter. Feed configuration is maintained by trusted repository administrators;
  it is not an arbitrary user-submitted URL API.
- `KUDAGO_ENABLED=true`: only after permitted API access/reuse is confirmed.
  This remains opt-in, and no live source contract is claimed verified by the
  fixture tests.
- No sources configured produces an empty review artifact. No events are invented.
- No `SUPABASE_URL`, service-role key or publication flag is needed by this workflow.

Feed requests are bounded to 4 MiB and 20 seconds. Cross-host redirects,
credentials in URLs, nonstandard ports and literal private/local destinations
are rejected. This is a trusted-feed collector, not a general-purpose SSRF-safe
fetch service; configuring an authorized public feed remains an operator task.
One failed source does not discard another source's review rows.

## JSON feed contract (version 2)

A feed returns a JSON array. Each event requires:

| Field | Meaning |
|---|---|
| `source_event_id` | Provider-owned stable string/integer listing ID; never inferred from title, URL or time |
| `occurrence_id` | Stable provider-owned session ID when a listing has multiple sessions |
| `title`, `address` | Nonempty usable text; title 3–300 characters |
| `start_at` | ISO 8601 timestamp with explicit timezone |
| `latitude`, `longitude` | Finite coordinates inside the collection bounds |
| `url` | Public HTTPS source URL; meaningful query identifiers are retained |

Optional: `end_at`, `cancelled` (boolean), `source_updated_at` (timezone-aware
timestamp), `venue_name`, `description`, `category`.
Supported collection categories: tennis, padel, sports, music, theater, cinema,
arts, food, community, education, outdoors and other.

The source/occurrence identity is independent of mutable title, URL and schedule.
Repeated identical rows collapse; conflicting rows sharing one identity make the
source snapshot incomplete. Cross-source deduplication is deliberately not
claimed: this hash is a source identity, not the existing database fingerprint.

The collection window is 30 days. Ongoing events with a known future end are
retained. Past/out-of-window or invalid rows are rejected conservatively, so
their source snapshot cannot authorize later retirement of database rows.

## Review artifact

`data/moscow-events.pending.json` is a **versioned object**, replacing the old
unversioned array:

```json
{
  "schema_version": 2,
  "generated_at": "2026-10-27T04:00:00+03:00",
  "city": "Moscow",
  "window": {
    "from": "2026-10-27T04:00:00+03:00",
    "to": "2026-11-26T04:00:00+03:00"
  },
  "publishable": false,
  "sources": [],
  "events": []
}
```

Each source report includes status, completeness, fetched/accepted/rejected and
duplicate counts, an empty-result flag and a sanitized failure summary.
A partial/failed source produces a nonzero collector exit status, but the
workflow still uploads the review artifact for diagnosis (seven-day retention).
All rows remain `pending_review`, and their coordinate precision is `unknown`:
being inside a broad Moscow bounding box does not prove venue accuracy.
Transport errors containing signed URLs or credentials are not copied to reports.

## KudaGo boundary

The adapter preserves the native listing ID, venue and end time. It requests
numbered pages from the fixed Moscow API endpoint. Invalid pagination or reaching
the page cap with more results outstanding marks the snapshot incomplete rather
than silently treating the first five pages as complete.

A single occurrence can use its listing's native ID. Multi-occurrence listings
without stable native occurrence IDs are quarantined, not assigned mutable
start-time/index identities. The live API's occurrence identity, expanded place
shape, pagination, cancellation and update semantics still require verification.
No invented KudaGo cancellation field is assumed. Generic approved JSON feeds
can already supply explicit cancellation and source-update information.

## Remaining ordered publication gates

1. Verify one permitted live source and its occurrence/lifecycle contract against
   real responses. Do not enable additional sources merely to fill the map.
2. Replace the retired direct writer with the existing shared server ingestion
   path (`external_events`, not a new table). Add source/city-scoped execution,
   Moscow location verification and country-aware geocoding. The current server
   registry, coordinate validator and geocoder are Cyprus-specific.
3. Reuse and test source identity, provenance, cross-source authority/deduplication,
   database constraints and the database lease. Protect distinct same-day
   sessions from the existing day-based fingerprint and fuzzy time tolerance.
   Reconcile only complete, healthy, anomaly-reviewed source/window snapshots.
   Handle explicit cancellation and expiry; never delete on empty/failed feeds.
4. Test staging with production-equivalent RLS, anonymous/authenticated visibility,
   Moscow map pins, timezone/category/source labels, retry/concurrency and rollback.
   External listings may have the existing explicit user intent UI; ingestion
   must never create attendees, user events, chats or notifications.
5. Resolve deployment CI failures, then enable a bounded one-source canary through
   a protected workflow. Turning ingestion off stops new writes; rollback must
   additionally unpublish only the canary-owned rows already visible.

No database write, production feed approval, staging deployment or completed
rollout is implied by this collection-only beta.

## Tests

```sh
PYTHONPATH=scripts/events python -m unittest discover -s scripts/events -p 'test_*.py' -v
```

Tests are deterministic and use synthetic response shapes and mocked transports.
They cover identity edits/collisions, separate occurrences, time and coordinate
validation, cancellation/end preservation, duplicate conflicts, source isolation,
size and pagination caps, sanitized errors, artifacts on failure and the retired
publisher. They do not replace live API or database/map staging verification.
