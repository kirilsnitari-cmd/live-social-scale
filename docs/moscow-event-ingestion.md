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

- `MMDM_ENABLED=true` opts into a keyless collection-only preview of the Moscow
  International House of Music. The adapter reads the visible official programme
  and repertoire changes, using the title link's event_pk as session identity.
  Only the four known on-site halls use the building location. This sample is
  always marked incomplete for reconciliation. It is not a staging-map source.
- `MOSCOW_EVENT_FEEDS`: optional repository secret containing explicitly approved
  HTTPS JSON feeds, e.g.
  `[{"name":"approved_source","url":"https://example.org/events.json"}]`.
- Names must be unique lowercase source identifiers. `mmdm` and `kudago` are reserved for their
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

## Shared server integration (implemented, staging only)

The existing endpoint now has a separate authenticated capability:

`POST /api/public/ingest-external-events?target=moscow-staging&mode=validate`

It revalidates the complete v2 snapshot before creating a database client. Modes:

| Mode | Effect |
|---|---|
| `validate` (default) | Check schema, source authorization, native IDs, URLs, timestamps and geography; zero database calls |
| `review` | Use the shared ingestion pipeline to save unpublished rows in the separate staging database |
| `map` | Publish only in the separate staging database, after an additional server-side switch and a complete nonempty snapshot |

The production Cyprus request path keeps its existing authentication and default
adapters. Moscow is deliberately absent from the default server city registry.
Its explicit scope supplies Russia-aware geocoding and bounds; Cyprus's reviewed
venue catalogue is not applied to similarly named Moscow venues. A feed point is
never promoted to an exact pin. Unknown points remain city-level and are
excluded by the map.

Both paths use the shared persistence helper. It looks up native identity,
provenance aliases, then fingerprint; merges source references; preserves a
higher-authority primary; rejects cross-city identity collisions; and surfaces
database errors. A secondary source still finds the original UUID after its
fingerprint changes. Older provider updates and older snapshots cannot roll
back newer source observations.

Moscow uses conservative exact cross-source grouping by normalized title,
full UTC session time and venue/address within the city. Distinct same-day
sessions and title numbers are preserved. Ambiguous same-source collisions are
rejected for review rather than merged. Fuzzy cross-source matching remains a
future source-specific verification task; the legacy three-hour rule is not
used for Moscow.

Staging ingestion acquires the existing database lease, limits each snapshot to
100 rows and uses a two-minute processing budget (well below the lease TTL).
Database requests have a 15-second timeout. Expiry shares the client's two-hour
fallback when no end time is known. Finished imported markers are filtered even
inside the client's six-hour fetch lookback.

Absence-based reconciliation is off by default and is scoped to city, source
and covered time window. It requires a complete, nonempty, error-free snapshot.
It refuses a disappearance exceeding 25% of active rows, a window over 500
stored rows, an older snapshot than stored source observations, or uncertain
multi-source ownership. These guards never authorize deleting rows. Explicit
cancellation and known expiry unpublish rows while preserving their identity.

## Staging configuration

All server settings belong to protected server environment variables, never
`VITE_` variables, browser code or chat messages:

| Server variable | Required value/purpose |
|---|---|
| `MOSCOW_STAGING_ENABLED` | `true` to expose the staging capability; default disabled |
| `MOSCOW_STAGING_INGEST_SECRET` | Separate random secret of at least 32 characters |
| `MOSCOW_STAGING_SOURCES` | Explicit JSON source registry; first beta accepts only `["kudago"]` after source verification/permission |
| `MOSCOW_STAGING_PROJECT_REF` | Exact 20-character staging project reference |
| `MOSCOW_STAGING_SUPABASE_URL` | Exact HTTPS origin for that staging project |
| `MOSCOW_STAGING_SERVICE_ROLE_KEY` | Separate staging-only server key |
| `SUPABASE_URL` | Existing production URL, used to reject a matching staging target |
| `MOSCOW_STAGING_MAP_ENABLED` | Additional `true` switch for staging map mode; default disabled |
| `MOSCOW_STAGING_RECONCILE` | Optional `true` only after staging reconciliation tests; default disabled |

The database target and key must differ from the production project and key.
Apply production-equivalent migrations/RLS to the separate staging project.
To inspect pins, a separate staging app must also read that project's database
with its public key; importing into staging does not change the production map.

The workflow remains collection-only and never receives these database keys.
For a deliberate operator test, configure only `MOSCOW_STAGING_APP_URL` (HTTPS
app origin) and `MOSCOW_STAGING_INGEST_SECRET` in the local environment, then run:

```sh
python scripts/events/stage_moscow.py
python scripts/events/stage_moscow.py --mode review
```

The first command validates without database writes; the second saves hidden
staging rows. `--mode map` requires the additional server switch. Snapshots must
be no more than one hour old and within the 100-row beta limit. Never truncate
an artifact while retaining a complete-source claim. Larger/ambiguous source
responses need a reviewed source/window strategy before staging map mode.

## Remaining deployment gates

1. Verify permitted access and the real source response contract, including
   expanded places, native occurrence identity, pagination, cancellation and
   update semantics. Fixtures do not establish API permission or live correctness.
2. Configure the separate staging project and app; execute real database tests
   with production-equivalent constraints and RLS. Test anonymous/authenticated
   reads, forbidden client imports, identity conflicts, replay, concurrency,
   cancellation, expiry and rollback. Current integration tests use a fake DB.
3. Resolve the existing deployment dependency-audit failure. Then verify the map,
   source attribution, Moscow time/category presentation and return-to-app refresh
   in the staging UI.
4. Rehearse a bounded one-source staging canary. Disabling the endpoint stops new
   writes; additionally unpublish the canary-owned staging rows for rollback.
   Production publication remains absent until these gates pass and its reviewed
   rollout path is implemented.

No real database write, source approval, staging deployment or completed rollout
is implied by the unit/integration test results.

## Tests

```sh
PYTHONPATH=scripts/events python -m unittest discover -s scripts/events -p 'test_*.py'
node --experimental-strip-types --import ./scripts/events/register-ts.mjs --test scripts/events/test_*.mjs
```

The GitHub workflow runs both suites on changes to ingestion, the staging
endpoint and relevant map/time files. Node 24 runs the actual TypeScript modules
without stubbing/transpiling their implementation; a small resolver handles the
repository's bundler-style import paths.

The suites cover the collector, safe submission client, shared persistence,
Moscow/legacy Cyprus paths, native occurrence deduplication, source authority,
snapshot replay, cancellation/expiry, reconciliation limits, endpoint auth,
staging target isolation, database errors and concurrent lease behavior.
A cross-language test sends a Python-produced snapshot through the TypeScript
server validator, including a Unicode occurrence ID. Transport and database
fixtures are synthetic; no tests fetch live sources or write to a real database.

## House of Music map preview

After collecting with MMDM_ENABLED=true, open the workflow artifact's
LiveSocial-Moscow.html in a browser and select the venue marker. For a local
LiveSocial dev server, generate the same page into its public directory:

    python scripts/events/mmdm_map.py data/moscow-events.pending.json public/test-map/mmdm.html

Open /test-map/mmdm.html on that server. The preview reads the successful
snapshot, lists upcoming sessions in Moscow time, and supports filtering by
hall. The basemap requires internet access; event details are embedded in
the HTML. Each collection produces a new preview file.

Run `bun run dev:mmdm` to refresh the live programme and start the standard
LiveSocial dev map with the venue enabled. For an existing staging build:
Place the generated mmdm.json from the collection artifact at
public/test-map/mmdm.json (or generate directly to this path with mmdm_map.py).
Start the dev server or build the staging app with VITE_MMDM_PREVIEW=true.
Select Moscow and the All or Events layer. The building marker opens the
programme in a drawer. Replacing the JSON on the preview host refreshes
the programme on the next poll. The flag defaults to off.
