import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { snapshotPlan, approvedMoscowSources } from "../../src/lib/ingest/moscow-snapshot.server.ts";
import { MOSCOW_SCOPE, occurrenceFingerprint, coordinateInScope } from "../../src/lib/ingest/moscow-scope.server.ts";
import { storeExternalGroup } from "../../src/lib/ingest/store.server.ts";
import { reconcileScopedEvents } from "../../src/lib/ingest/lifecycle.server.ts";
import { runIngestion, groupCandidates } from "../../src/lib/ingest/pipeline.server.ts";
import { handleMoscowStaging, stagingDatabaseSettings } from "../../src/lib/ingest/moscow-staging.server.ts";
import { geocodeQuery, trustedGeocodePoint } from "../../src/lib/ingest/geocode.server.ts";
import { eventEndsAtMs } from "../../src/lib/event-end.ts";
import { fakeDatabase } from "./fake-database.mjs";

const NOW = new Date("2026-10-27T09:00:00Z");
const hash = (id, occurrence = null) => createHash("sha256").update(JSON.stringify(["kudago", id, occurrence])).digest("hex");
function snapshot(overrides = {}) {
  return {
    schema_version: 2, generated_at: NOW.toISOString(), city: "Moscow", publishable: false,
    window: { from: NOW.toISOString(), to: "2026-11-26T09:00:00Z" },
    sources: [{ source: "kudago", status: "ok", complete: true, fetched: 1, accepted: 1, rejected: 0, deduplicated: 0 }],
    events: [{
      external_id: hash("42"), source_event_id: "42", occurrence_id: null, source: "kudago",
      title: "Турнир 2026", address: "Москва, улица Лужники, 24", venue_name: "Лужники",
      url: "https://kudago.com/msk/event/tennis/", start_at: "2026-10-28T15:00:00+03:00",
      end_at: "2026-10-28T17:00:00+03:00", latitude: 55.715, longitude: 37.553,
      category: "tennis", description: "", source_updated_at: null, cancelled: false,
      coord_precision: "unknown", import_status: "pending_review",
    }], ...overrides,
  };
}
const plan = (s = snapshot()) => snapshotPlan(s, ["kudago"], NOW);
const candidate = () => plan().adapters[0].run().then((r) => r.candidates[0]);
const geo = async () => null;
const opts = (p = plan(), extra = {}) => ({
  adapters: p.adapters, scope: MOSCOW_SCOPE, window: p.window, now: NOW, publish: false, geocode: geo, ...extra,
});
const reference = (source, id) => ({ source, sourceEventId: id, sourceUrl: "https://example.org/" + id });
function write(overrides = {}) {
  return {
    source: "kudago", source_event_id: "42", source_url: "https://kudago.com/msk/event/tennis/",
    title: "Tournament", starts_at: "2026-10-28T12:00:00Z", ends_at: null,
    fingerprint: "fp", city: "Moscow", source_refs: [reference("kudago", "42")],
    last_seen_at: NOW.toISOString(), updated_at: NOW.toISOString(), is_published: false,
    status: "active", ...overrides,
  };
}
const sourceScope = (extra = {}) => ({
  city: "Moscow", source: "kudago", fromIso: NOW.toISOString(), toIso: "2026-11-26T09:00:00Z",
  now: NOW.toISOString(), startedAt: NOW.toISOString(), complete: true, nonempty: true, reconcile: true, ...extra,
});
const env = () => ({
  MOSCOW_STAGING_ENABLED: "true", MOSCOW_STAGING_INGEST_SECRET: "staging-secret-".repeat(4),
  MOSCOW_STAGING_SOURCES: '["kudago"]', MOSCOW_STAGING_PROJECT_REF: "s".repeat(20),
  MOSCOW_STAGING_SUPABASE_URL: "https://" + "s".repeat(20) + ".supabase.co",
  MOSCOW_STAGING_SERVICE_ROLE_KEY: "staging-key-".repeat(4), SUPABASE_URL: "https://" + "p".repeat(20) + ".supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "production-key-".repeat(4),
});
function request(s = snapshot(), mode = "validate", secret = env().MOSCOW_STAGING_INGEST_SECRET) {
  return new Request("https://stage.example.org/api/public/ingest-external-events?target=moscow-staging&mode=" + mode, {
    method: "POST", headers: { authorization: "Bearer " + secret, "content-type": "application/json" }, body: JSON.stringify(s),
  });
}

test("snapshot preserves native provenance and converts Moscow time and categories", async () => {
  const c = await candidate();
  assert.equal(c.startsAt, "2026-10-28T12:00:00.000Z");
  assert.equal(c.sourceEventId, hash("42"));
  assert.equal(c.nativeSourceEventId, "42");
  assert.equal(c.category, "sports");
  assert.equal(c.timezone, "Europe/Moscow");
});

test("server revalidates identity, URL, timestamps, coordinates and trust flags before writes", () => {
  const cases = [
    (s) => s.events[0].external_id = "forged",
    (s) => s.events[0].url = "https://untrusted.example.org/e",
    (s) => s.events[0].start_at = "2026-10-28T15:00:00",
    (s) => s.events[0].latitude = 34.7,
    (s) => s.events[0].cancelled = "false",
    (s) => s.events[0].import_status = "approved",
    (s) => s.events[0].coord_precision = "exact",
    (s) => s.sources[0].accepted = 2,
    (s) => s.generated_at = "2026-10-26T09:00:00Z",
    (s) => s.events.push(s.events[0]),
  ];
  for (const change of cases) { const s = snapshot(); change(s); assert.throws(() => plan(s)); }
});

test("source approvals are explicit; an empty registry authorizes nothing", () => {
  assert.deepEqual(approvedMoscowSources('["kudago"]'), ["kudago"]);
  for (const setting of [undefined, "[]", '["unknown"]', '["kudago","kudago"]']) assert.throws(() => approvedMoscowSources(setting));
});

test("incomplete and empty snapshots cannot claim publication completeness", () => {
  const s = snapshot(); Object.assign(s.sources[0], { complete: false, status: "partial" });
  assert.equal(plan(s).complete, false);
  const empty = snapshot({ events: [], sources: [{ ...snapshot().sources[0], fetched: 0, accepted: 0 }] });
  assert.equal(plan(empty).complete, false);
});

test("Moscow geography cannot silently use the Cyprus region or venue catalogue", async () => {
  assert.equal(coordinateInScope(34.7, 33, MOSCOW_SCOPE), false);
  const db = fakeDatabase();
  await runIngestion(db, opts());
  assert.equal(db.tables.external_events[0].coord_precision, "city");
  assert.equal(db.tables.external_events[0].lat, MOSCOW_SCOPE.lat);
  assert.equal(db.tables.external_events[0].is_published, false);
  assert.match(geocodeQuery({ venueName: "Лужники", address: "Москва", city: "Moscow" }, MOSCOW_SCOPE), /Russia$/);
});

test("a verified concrete Moscow geocode can become a staging pin", async () => {
  const feature = { center: [37.553, 55.715], place_name: "Лужники 24, Москва, Russia", place_type: ["poi"], relevance: 0.99 };
  const point = trustedGeocodePoint(feature, MOSCOW_SCOPE, "Лужники 24, Москва, Russia");
  assert.ok(point);
  assert.equal(trustedGeocodePoint({ ...feature, place_type: ["place"] }, MOSCOW_SCOPE, "Лужники 24"), null);
  const db = fakeDatabase();
  await runIngestion(db, opts(plan(), { publish: true, geocode: async () => point }));
  assert.equal(db.tables.external_events[0].coord_precision, "venue");
  assert.equal(db.tables.external_events[0].is_published, true);
});

test("same-day sessions remain separate and title numbers remain meaningful", async () => {
  const c = await candidate();
  const later = { ...c, sourceEventId: "another", startsAt: "2026-10-28T14:00:00Z" };
  assert.equal(groupCandidates([c, later], true).length, 2);
  assert.notEqual(occurrenceFingerprint(c), occurrenceFingerprint({ ...c, title: "Турнир 2027" }));
  assert.throws(() => groupCandidates([c, { ...c, sourceEventId: "distinct-native-session" }], true));
  assert.throws(() => groupCandidates([{ ...c, source: "etko", sourceEventId: "owner" }, c,
    { ...c, sourceEventId: "distinct-native-session" }], true));
});

test("exact cross-source copies share one group and preserve the authoritative primary", async () => {
  const c = await candidate();
  const groups = groupCandidates([c, { ...c, source: "etko", sourceEventId: "organizer-42" }], true);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].primary.source, "etko");
  assert.equal(groups[0].refs.length, 2);
});

test("shared store is idempotent and rescheduling preserves UUID", async () => {
  const db = fakeDatabase();
  await storeExternalGroup(db, write(), true);
  const id = db.tables.external_events[0].id;
  await storeExternalGroup(db, write({ starts_at: "2026-10-29T12:00:00Z", fingerprint: "moved" }), true);
  assert.equal(db.tables.external_events.length, 1);
  assert.equal(db.tables.external_events[0].id, id);
  assert.equal(db.tables.external_events[0].fingerprint, "moved");
});

test("shared store merges source refs without overwriting higher-authority data", async () => {
  const db = fakeDatabase();
  await storeExternalGroup(db, write({ source: "etko", source_event_id: "owner", title: "Official title", source_refs: [reference("etko", "owner")] }));
  await storeExternalGroup(db, write({ cancelled: true, status: "cancelled", is_published: false }), true);
  const row = db.tables.external_events[0];
  assert.equal(db.tables.external_events.length, 1);
  assert.equal(row.title, "Official title");
  assert.equal(row.status, "active");
  assert.equal(row.source_refs.length, 2);
  await storeExternalGroup(db, write({ fingerprint: "rescheduled-copy" }), true);
  assert.equal(db.tables.external_events.length, 1, "secondary source identity finds provenance after its fingerprint changes");
});

test("older provider updates do not reactivate or overwrite newer data", async () => {
  const db = fakeDatabase();
  await storeExternalGroup(db, write({ status: "cancelled", source_updated_at: "2026-10-27T08:00:00Z" }), true);
  await storeExternalGroup(db, write({ status: "active", source_updated_at: "2026-10-26T08:00:00Z" }), true);
  assert.equal(db.tables.external_events[0].status, "cancelled");
});

test("identity collisions cannot overwrite another city or another native session", async () => {
  const db = fakeDatabase([{ id: "old", ...write({ city: "Limassol" }) }]);
  await assert.rejects(storeExternalGroup(db, write(), true));
  db.tables.external_events[0].city = "Moscow";
  await assert.rejects(storeExternalGroup(db, write({ source_event_id: "different", source_refs: [reference("kudago", "different")] }), true));
  assert.equal(db.calls.filter((c) => c.action === "update").length, 0);
});

test("explicit cancellation updates and hides an existing event", async () => {
  const db = fakeDatabase();
  await runIngestion(db, opts(plan(), { publish: true }));
  const s = snapshot(); s.events[0].cancelled = true;
  await runIngestion(db, opts(plan(s), { publish: true }));
  assert.equal(db.tables.external_events.length, 1);
  assert.equal(db.tables.external_events[0].status, "cancelled");
  assert.equal(db.tables.external_events[0].is_published, false);
});

test("shared pipeline still accepts a Cyprus adapter without opting into Moscow", async () => {
  const c = { ...await candidate(), source: "etko", sourceEventId: "cyprus-1", city: "Limassol",
    venueName: "Limassol Marina", address: "Limassol, Cyprus", timezone: "Europe/Nicosia" };
  const db = fakeDatabase();
  await runIngestion(db, { adapters: [{ source: "etko", run: async () => ({ source: "etko", candidates: [c], skipped: 0 }) }], now: NOW });
  assert.equal(db.tables.external_events[0].city, "Limassol");
  assert.equal(db.tables.external_events[0].coord_precision, "venue");
  assert.equal(db.tables.external_events[0].is_published, true);
});

test("expired rows follow the client end-time rule and lifecycle stays within city/source", async () => {
  const rows = [
    { id: "expired", ...write({ starts_at: "2026-10-27T06:00:00Z", ends_at: null }) },
    { id: "ongoing", ...write({ source_event_id: "2", starts_at: "2026-10-27T06:00:00Z", ends_at: "2026-10-27T10:00:00Z" }) },
    { id: "cyprus", ...write({ city: "Limassol", starts_at: "2026-10-27T06:00:00Z" }) },
    { id: "other", ...write({ source: "etko", starts_at: "2026-10-27T06:00:00Z" }) },
  ];
  const db = fakeDatabase(rows);
  await reconcileScopedEvents(db, sourceScope({ complete: false, nonempty: false }));
  assert.equal(db.tables.external_events.find((r) => r.id === "expired").status, "ended");
  for (const id of ["ongoing", "cyprus", "other"]) assert.equal(db.tables.external_events.find((r) => r.id === id).status, "active");
  assert.equal(eventEndsAtMs(rows[0]), Date.parse("2026-10-27T08:00:00Z"));
});

test("empty, failed, incomplete and disabled reconciliation preserve missing events", async () => {
  for (const extra of [{ complete: false }, { nonempty: false }, { reconcile: false }]) {
    const db = fakeDatabase([{ id: "missing", ...write({ last_seen_at: "2026-10-26T09:00:00Z" }) }]);
    await reconcileScopedEvents(db, sourceScope(extra));
    assert.equal(db.tables.external_events[0].status, "active");
  }
});

test("large disappearance blocks retirement before a destructive update", async () => {
  const db = fakeDatabase([{ id: "missing", ...write({ last_seen_at: "2026-10-26T09:00:00Z" }) }]);
  await assert.rejects(reconcileScopedEvents(db, sourceScope()), /anomaly/);
  assert.equal(db.tables.external_events[0].status, "active");
});

test("healthy nonempty source retires a bounded missing row but preserves multi-source refs", async () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({ id: String(i), ...write({
    source_event_id: String(i), fingerprint: String(i), last_seen_at: i === 0 ? "2026-10-26T09:00:00Z" : NOW.toISOString(),
  }) }));
  rows.push({ id: "shared", ...write({ last_seen_at: "2026-10-26T09:00:00Z", source_refs: [reference("kudago", "42"), reference("etko", "owner")] }) });
  const db = fakeDatabase(rows);
  const result = await reconcileScopedEvents(db, sourceScope());
  assert.equal(result.retired, 1);
  assert.equal(db.tables.external_events.find((r) => r.id === "0").status, "stale");
  assert.equal(db.tables.external_events.find((r) => r.id === "shared").status, "active");
});

test("staging configuration refuses production project and copied production key", () => {
  assert.match(stagingDatabaseSettings(env()).url, /supabase.co$/);
  assert.throws(() => stagingDatabaseSettings({ ...env(), MOSCOW_STAGING_SUPABASE_URL: env().SUPABASE_URL }));
  assert.throws(() => stagingDatabaseSettings({ ...env(), MOSCOW_STAGING_SERVICE_ROLE_KEY: env().SUPABASE_SERVICE_ROLE_KEY }));
});

test("disabled/unauthenticated staging cannot obtain a database client", async () => {
  const createAdmin = () => { throw new Error("must not reach DB"); };
  assert.equal((await handleMoscowStaging(request(), {}, { createAdmin })).status, 404);
  assert.equal((await handleMoscowStaging(request(snapshot(), "review", "wrong"), env(), { createAdmin })).status, 401);
});

test("validate mode performs no DB calls and invalid mixed batches fail before writes", async () => {
  let calls = 0;
  const deps = { now: () => NOW, createAdmin: async () => { calls++; return fakeDatabase(); } };
  const result = await handleMoscowStaging(request(), env(), deps);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).databaseWrites, 0);
  const bad = snapshot(); bad.events.push({ ...bad.events[0], source: "unknown" });
  assert.equal((await handleMoscowStaging(request(bad, "review"), env(), deps)).status, 400);
  assert.equal(calls, 0);
});

test("map staging requires an additional switch and complete snapshots", async () => {
  assert.equal((await handleMoscowStaging(request(snapshot(), "map"), env(), { now: () => NOW })).status, 403);
  const s = snapshot(); Object.assign(s.sources[0], { complete: false, status: "partial" });
  assert.equal((await handleMoscowStaging(request(s, "map"), { ...env(), MOSCOW_STAGING_MAP_ENABLED: "true" }, { now: () => NOW })).status, 409);
});

test("staging review uses shared pipeline and lease, with no user-event writes", async () => {
  const db = fakeDatabase();
  const result = await handleMoscowStaging(request(snapshot(), "review"), env(), {
    now: () => NOW, createAdmin: async () => db,
    ingest: (admin, options) => runIngestion(admin, { ...options, geocode: geo }),
  });
  assert.equal(result.status, 200);
  assert.equal(db.tables.external_events[0].is_published, false);
  assert.deepEqual(db.calls.filter((c) => c.rpc).map((c) => c.rpc), ["external_ingest_acquire", "external_ingest_release"]);
  assert.equal(db.leased, false);
  assert.ok(db.calls.filter((c) => c.table).every((c) => ["external_events", "external_ingestion_runs", "external_event_rejections"].includes(c.table)));
});

test("busy lease skips ingestion; errors release lease and surface failure", async () => {
  const db = fakeDatabase(); db.leased = true;
  let ingests = 0;
  const deps = { now: () => NOW, createAdmin: async () => db, ingest: async () => { ingests++; throw new Error("failure"); } };
  assert.equal((await handleMoscowStaging(request(snapshot(), "review"), env(), deps)).status, 409);
  assert.equal(ingests, 0);
  db.leased = false;
  assert.equal((await handleMoscowStaging(request(snapshot(), "review"), env(), deps)).status, 502);
  assert.equal(db.leased, false);
});

test("an older snapshot cannot roll back a schedule when the source has no updated_at", async () => {
  const db = fakeDatabase();
  await storeExternalGroup(db, write({ title: "New schedule", source_refs: [{ ...reference("kudago", "42"), observedAt: "2026-10-27T09:00:00Z" }] }), true);
  await storeExternalGroup(db, write({ title: "Old schedule", source_refs: [{ ...reference("kudago", "42"), observedAt: "2026-10-27T08:30:00Z" }] }), true);
  assert.equal(db.tables.external_events[0].title, "New schedule");
  assert.equal(db.tables.external_events[0].source_refs[0].observedAt, "2026-10-27T09:00:00Z");
});

test("an older snapshot cannot retire events first seen in a newer snapshot", async () => {
  const db = fakeDatabase([{ id: "new-event", ...write({ last_seen_at: "2026-10-27T08:30:00Z",
    source_refs: [{ ...reference("kudago", "42"), observedAt: "2026-10-27T09:30:00Z" }] }) }]);
  await assert.rejects(reconcileScopedEvents(db, sourceScope()), /Older snapshot/);
  assert.equal(db.tables.external_events[0].status, "active");
});

test("oversized and quality-rejected batches fail before obtaining a DB client", async () => {
  let clients = 0;
  const deps = { now: () => NOW, createAdmin: async () => { clients++; return fakeDatabase(); } };
  const oversized = snapshot(); oversized.events = Array.from({ length: 101 }, () => oversized.events[0]);
  assert.equal((await handleMoscowStaging(request(oversized, "review"), env(), deps)).status, 400);
  const placeholder = snapshot(); placeholder.events[0].title = "Test";
  assert.equal((await handleMoscowStaging(request(placeholder, "review"), env(), deps)).status, 400);
  const largeBody = new Request("https://stage.example.org/?mode=review", { method: "POST",
    headers: { authorization: "Bearer " + env().MOSCOW_STAGING_INGEST_SECRET }, body: "x".repeat(2 * 1024 * 1024 + 1) });
  assert.equal((await handleMoscowStaging(largeBody, env(), deps)).status, 400);
  assert.equal(clients, 0);
});

test("publication flags never redirect staging writes to production", async () => {
  const settings = [];
  const db = fakeDatabase();
  const result = await handleMoscowStaging(request(snapshot(), "map"), {
    ...env(), MOSCOW_STAGING_MAP_ENABLED: "true", MOSCOW_PUBLISH_ENABLED: "true",
  }, {
    now: () => NOW, createAdmin: async (config) => { settings.push(config); return db; },
    ingest: (admin, options) => runIngestion(admin, { ...options, geocode: geo }),
  });
  assert.equal(result.status, 200);
  assert.equal(settings[0].url, env().MOSCOW_STAGING_SUPABASE_URL);
  assert.notEqual(settings[0].key, env().SUPABASE_SERVICE_ROLE_KEY);
  assert.equal(db.tables.external_events[0].is_published, true);
  assert.equal(db.tables.external_events[0].coord_precision, "city", "unverified coordinates remain excluded by the map");
});

test("database write failures and missing audit surface a failed staging response", async () => {
  for (const table of ["external_events", "external_ingestion_runs"]) {
    const db = fakeDatabase(); db.failTable = table;
    const result = await handleMoscowStaging(request(snapshot(), "review"), env(), {
      now: () => NOW, createAdmin: async () => db,
      ingest: (admin, options) => runIngestion(admin, { ...options, geocode: geo }),
    });
    assert.equal(result.status, 502);
    assert.equal(db.leased, false);
  }
});

test("concurrent staging requests cannot both ingest", async () => {
  const db = fakeDatabase();
  let release, entered;
  const barrier = new Promise((r) => { release = r; });
  const started = new Promise((r) => { entered = r; });
  const deps = { now: () => NOW, createAdmin: async () => db, ingest: async () => {
    entered(); await barrier;
    return { sources: [], retired: 0, startedAt: NOW.toISOString(), finishedAt: NOW.toISOString() };
  } };
  const first = handleMoscowStaging(request(snapshot(), "review"), env(), deps);
  await started;
  const second = await handleMoscowStaging(request(snapshot(), "review"), env(), deps);
  assert.equal(second.status, 409);
  release();
  assert.equal((await first).status, 200);
  assert.equal(db.leased, false);
});

test("a Python-produced collector snapshot is accepted by the shared server contract", async () => {
  const { spawnSync } = await import("node:child_process");
  const python = spawnSync("python", ["-c", [
    "import datetime as dt, json",
    "from collect_moscow import normalize",
    "now=dt.datetime.fromisoformat('2026-10-27T09:00:00+00:00')",
    "event=normalize(dict(source_event_id='42', occurrence_id='сеанс-1', title='Турнир 2026', address='Москва, Лужники 24', url='https://kudago.com/msk/event/tennis/', start_at='2026-10-28T15:00:00+03:00', latitude=55.715, longitude=37.553), 'kudago', now=now)",
    "print(json.dumps(dict(schema_version=2, generated_at=now.isoformat(), city='Moscow', publishable=False, window={'from':now.isoformat(),'to':'2026-11-26T09:00:00Z'}, sources=[dict(source='kudago', status='ok', complete=True, fetched=1, accepted=1, rejected=0, deduplicated=0)], events=[event]),ensure_ascii=False))",
  ].join("\n")], { encoding: "utf8", env: { ...process.env, PYTHONPATH: "scripts/events" } });
  assert.equal(python.status, 0, python.stderr);
  const accepted = plan(JSON.parse(python.stdout));
  assert.equal(accepted.total, 1);
  const result = await accepted.adapters[0].run();
  assert.equal(result.candidates[0].sourceOccurrenceId, "сеанс-1");
});

test("event editors retain their original date/time API alongside shared expiry", async () => {
  const editors = await import("../../src/lib/event-time.ts");
  for (const key of ["endForNewStart", "friendlyEventError", "localInputToISO", "toLocalInput", "validateEventTimes"]) {
    assert.equal(typeof editors[key], "function");
  }
  assert.equal(editors.validateEventTimes("2026-10-28T12:00", "2026-10-28T14:00"), null);
  assert.equal(editors.validateEventTimes("2026-10-28T14:00", "2026-10-28T12:00"), "endBeforeStart");
});
