/**
 * The ingestion pipeline: adapters → quality gate → dedupe → geocode → upsert.
 *
 * Design rules that must not drift:
 *  - external rows never become LiveSocial events; no user, host or community is
 *    ever fabricated. They live only in `external_events`.
 *  - one real-world event is one row. Extra sources for the same event are
 *    recorded in `source_refs`, they do not create a second card.
 *  - a row is only published when it passes the quality gate; only trusted or
 *    city-aware geocoded coordinates are stored, so the Map never guesses.
 *  - every run is accounted for in `external_ingestion_runs`, so a silently
 *    broken source is visible instead of looking like "no events".
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  fingerprintOf,
  isLikelyDuplicate,
  rejectReason,
} from "./normalize.server";
import { geocodeCached, geocodeQuery } from "./geocode.server";
import { isValidCyprusCoordinate, resolveSupportedCity } from "./cities.server";
import { verifiedVenue } from "./venues.server";
import type { SupportedCity } from "./cities.server";
import { coordinateInScope, scopeMatches, occurrenceFingerprint } from "./moscow-scope.server";
import { storeExternalGroup } from "./store.server";
import { reconcileScopedEvents } from "./lifecycle.server";
import {
  SOURCE_AUTHORITY,
  type ExternalEventAdapter,
  type AdapterResult,
  type ExternalEventCandidate,
  type ExternalSource,
} from "./types";

type Admin = SupabaseClient<Database>;

/** Rolling discovery window: nothing older than today, nothing beyond 90 days. */
export const WINDOW_DAYS = 90;

async function defaultAdapters(): Promise<ExternalEventAdapter[]> {
  const [
    { limassolMunicipalityAdapter }, { visitCyprusAdapter }, { ayiaNapaMunicipalityAdapter },
    { ticketmasterAdapter }, { limassolMarinaAdapter }, { limassolAgoraAdapter },
    { keshLimassolAdapter }, { etkoAdapter }, { cityOfDreamsAdapter }, { venueCalendarAdapters },
  ] = await Promise.all([
    import("./adapters/limassol-municipality.server"), import("./adapters/visit-cyprus.server"),
    import("./adapters/ayia-napa-municipality.server"), import("./adapters/ticketmaster.server"),
    import("./adapters/limassol-marina.server"), import("./adapters/limassol-agora.server"),
    import("./adapters/kesh-limassol.server"), import("./adapters/etko.server"),
    import("./adapters/city-of-dreams.server"), import("./adapters/venue-calendars.server"),
  ]);
  return [
    limassolMunicipalityAdapter,
    visitCyprusAdapter,
    ayiaNapaMunicipalityAdapter,
    ticketmasterAdapter,
    limassolMarinaAdapter,
    limassolAgoraAdapter,
    keshLimassolAdapter,
    etkoAdapter,
    cityOfDreamsAdapter,
    ...venueCalendarAdapters,
  ];
}

export type SourceReport = {
  source: ExternalSource;
  status: "ok" | "partial" | "failed" | "skipped";
  fetched: number;
  inserted: number;
  updated: number;
  deduped: number;
  skipped: number;
  /** Failed the validation gate; each one is written to the rejection log. */
  rejected: number;
  published: number;
  errors: number;
  error?: string;
};

/** One logged rejection — public source fields only, never credentials. */
type RejectionRow = {
  run_started_at: string;
  source: string;
  source_event_id: string | null;
  source_url: string | null;
  title: string | null;
  reason: string;
  detail: string | null;
};


function confidenceOf(candidate: ExternalEventCandidate, hasCoords: boolean): number {
  let score = 0.5;
  if (hasCoords) score += 0.2;
  if (candidate.venueName) score += 0.1;
  if (candidate.description) score += 0.05;
  if (candidate.imageUrl) score += 0.05;
  if (candidate.endsAt) score += 0.1;
  return Math.min(1, Number(score.toFixed(2)));
}

type Group = {
  fingerprint: string;
  primary: ExternalEventCandidate;
  refs: ExternalEventCandidate[];
};

/** Deterministic grouping: exact fingerprint first, then a conservative fuzzy pass. */
export function groupCandidates(candidates: ExternalEventCandidate[], occurrenceSafe = false): Group[] {
  const sorted = [...candidates].sort((a, b) => {
    const authority = SOURCE_AUTHORITY[b.source] - SOURCE_AUTHORITY[a.source];
    if (authority) return authority;
    if (a.startsAt !== b.startsAt) return a.startsAt < b.startsAt ? -1 : 1;
    return a.sourceEventId.localeCompare(b.sourceEventId);
  });

  const groups: Group[] = [];
  for (const candidate of sorted) {
    const fingerprint = occurrenceSafe ? occurrenceFingerprint(candidate) : fingerprintOf(candidate);
    const exact = groups.find((group) => group.fingerprint === fingerprint);
    if (occurrenceSafe && exact?.refs.some((ref) => ref.source === candidate.source
        && ref.sourceEventId !== candidate.sourceEventId)) {
      throw new Error("Ambiguous native sessions require review");
    }
    const fuzzy =
      exact ??
      (occurrenceSafe ? undefined : groups.find((group) =>
        isLikelyDuplicate(
          {
            title: group.primary.title,
            startsAt: group.primary.startsAt,
            venueName: group.primary.venueName,
            latitude: group.primary.latitude,
            longitude: group.primary.longitude,
          },
          {
            title: candidate.title,
            startsAt: candidate.startsAt,
            venueName: candidate.venueName,
            latitude: candidate.latitude,
            longitude: candidate.longitude,
          },
        ),
      ));

    if (fuzzy) {
      fuzzy.refs.push(candidate);
      // Fill gaps from the lower-authority duplicate without overwriting.
      const primary = fuzzy.primary;
      primary.latitude ??= candidate.latitude;
      primary.longitude ??= candidate.longitude;
      primary.venueName ??= candidate.venueName;
      primary.address ??= candidate.address;
      primary.imageUrl ??= candidate.imageUrl;
      primary.description ??= candidate.description;
      primary.endsAt ??= candidate.endsAt;
      if (primary.isFree == null) primary.isFree = candidate.isFree;
      continue;
    }
    groups.push({ fingerprint, primary: candidate, refs: [candidate] });
  }
  return groups;
}

export type IngestionResult = {
  startedAt: string;
  finishedAt: string;
  sources: SourceReport[];
  retired: number;
};

export type IngestionOptions = {
  adapters?: ExternalEventAdapter[];
  scope?: SupportedCity;
  window?: { fromIso: string; toIso: string };
  publish?: boolean;
  reconcile?: boolean;
  now?: Date;
  geocode?: typeof geocodeCached;
};

export async function runIngestion(admin: Admin, options: IngestionOptions = {}): Promise<IngestionResult> {
  const startedAt = options.now ?? new Date();
  const deadline = Date.now() + 120_000;
  const fromIso = options.window?.fromIso ?? startedAt.toISOString();
  const toIso = options.window?.toIso ?? new Date(startedAt.getTime() + WINDOW_DAYS * 86_400_000).toISOString();
  const window = { fromIso, toIso };
  const adapters = options.adapters ?? await defaultAdapters();
  const resolveCity = (candidate: ExternalEventCandidate) => options.scope
    ? (scopeMatches(candidate.city, options.scope) ? options.scope : null)
    : resolveSupportedCity(candidate.city, candidate.venueName, candidate.address);
  const validCoordinate = (lat: number | null, lng: number | null) => options.scope
    ? coordinateInScope(lat, lng, options.scope) : isValidCyprusCoordinate(lat, lng);

  // Source isolation: one adapter throwing (network, parser, provider outage)
  // must never abort the run for the other sources.
  const results = await Promise.all(
    adapters.map(async (adapter): Promise<AdapterResult> => {
      try {
        return await adapter.run(window);
      } catch (error) {
        console.error(`[ingest] adapter ${adapter.source} crashed`, error);
        return {
          source: adapter.source,
          candidates: [],
          skipped: 0,
          error: error instanceof Error ? error.message : "adapter crashed",
        };
      }
    }),
  );

  const reports = new Map<ExternalSource, SourceReport>();
  const accepted: ExternalEventCandidate[] = [];
  const rejections: RejectionRow[] = [];

  const reject = (
    candidate: ExternalEventCandidate,
    reason: string,
    detail?: string | null,
  ) => {
    rejections.push({
      run_started_at: startedAt.toISOString(),
      source: candidate.source,
      source_event_id: candidate.sourceEventId,
      source_url: candidate.sourceUrl,
      title: candidate.title.slice(0, 300),
      reason,
      detail: detail ?? null,
    });
    const report = reports.get(candidate.source);
    if (report) report.rejected += 1;
  };

  for (const result of results) {
    reports.set(result.source, {
      source: result.source,
      status: result.error
        ? result.error.startsWith("skipped:")
          ? "skipped"
          : result.candidates.length
            ? "partial"
            : "failed"
        : "ok",
      fetched: result.candidates.length,
      inserted: 0,
      updated: 0,
      deduped: 0,
      skipped: result.skipped,
      rejected: 0,
      published: 0,
      errors: result.error ? 1 : 0,

      ...(result.error ? { error: result.error.slice(0, 500) } : {}),
    });
  }

  for (const result of results) {
    for (const candidate of result.candidates) {
      const reason = rejectReason(candidate, window);
      if (reason) {
        reject(candidate, reason);
        continue;
      }
      // Island-wide gate: every source must identify one of the supported Cyprus
      // cities before the candidate can enter dedupe/geocoding. Municipality and
      // venue adapters already provide their city explicitly; national feeds are
      // classified from city, venue and address text.
      if (!resolveCity(candidate)) {
        reject(candidate, "outside_city", candidate.city ?? candidate.venueName ?? candidate.address ?? null);
        continue;
      }
      accepted.push(candidate);
    }
  }

  const groups = groupCandidates(accepted, Boolean(options.scope));

  for (const group of groups) {
    if (options.scope && Date.now() > deadline) throw new Error("Staging run budget exceeded");
    const report = reports.get(group.primary.source);
    if (report) report.deduped += group.refs.length - 1;

    const candidate = group.primary;
    let precision: "exact" | "venue" | "city" = "exact";

    // Resolve the city before geocoding: it determines the Mapbox proximity and
    // prevents an address in Nicosia/Larnaca/Paphos being pulled toward Limassol.
    const city = resolveCity(candidate);
    if (!city) {
      reject(candidate, "unsupported_city", candidate.city ?? candidate.address ?? null);
      continue;
    }

    // Never trust feed coordinates on their own: some providers attach a
    // precise-looking coordinate for a similarly named street or suburb. A pin
    // must come from the reviewed venue registry or from a geocoder result whose
    // returned label matches the requested venue/address.
    const known = options.scope ? null : verifiedVenue(candidate.venueName);
    if (known) {
      candidate.latitude = known.lat;
      candidate.longitude = known.lng;
      candidate.address = known.address;
      precision = "venue";
    } else {
      candidate.latitude = null;
      candidate.longitude = null;
      const query = geocodeQuery({
        venueName: candidate.venueName,
        address: candidate.address,
        city: candidate.city,
      }, city);
      if (query) {
        const point = await (options.geocode ?? geocodeCached)(admin, query, city);
        if (point) {
          candidate.latitude = point.lat;
          candidate.longitude = point.lng;
          precision = "venue";
        }
      }
    }

    // Last resort: keep the listing discoverable with an explicitly approximate
    // city centre. The client excludes coord_precision = "city" from the Map.
    if (!validCoordinate(candidate.latitude, candidate.longitude)) {
      candidate.latitude = city.lat;
      candidate.longitude = city.lng;
      precision = "city";
    }
    if (!validCoordinate(candidate.latitude, candidate.longitude)) {
      reject(candidate, "invalid_coordinates", `${candidate.latitude},${candidate.longitude}`);
      continue;
    }

    const nowIso = startedAt.toISOString();
    const row = {
      source: candidate.source,
      source_event_id: candidate.sourceEventId,
      source_url: candidate.sourceUrl,
      title: candidate.title.slice(0, 300),
      description: candidate.description,
      starts_at: candidate.startsAt,
      ends_at: candidate.endsAt,
      timezone: candidate.timezone,
      is_all_day: candidate.isAllDay,
      venue_name: candidate.venueName,
      address: candidate.address,
      city: city.name,
      lat: candidate.latitude,
      lng: candidate.longitude,
      coord_precision: precision,
      category: candidate.category,
      source_image_url: candidate.imageUrl,
      price_min: candidate.priceMin,
      price_max: candidate.priceMax,
      currency: candidate.currency,
      is_free: candidate.isFree,
      status: candidate.cancelled ? "cancelled" : "active",
      fingerprint: group.fingerprint,
      source_refs: group.refs.map((ref) => ({
        source: ref.source,
        sourceEventId: ref.sourceEventId,
        sourceUrl: ref.sourceUrl,
        ...(ref.observedAt ? { observedAt: ref.observedAt } : {}),
        ...(ref.nativeSourceEventId ? { nativeSourceEventId: ref.nativeSourceEventId, occurrenceId: ref.sourceOccurrenceId ?? null } : {}),
      })),
      last_seen_at: nowIso,
      source_updated_at: candidate.sourceUpdatedAt,
      import_confidence: confidenceOf(candidate, precision !== "city"),
      is_published: options.publish !== false && !candidate.cancelled,
      updated_at: nowIso,
    };

    try {
      const saved = await storeExternalGroup(admin, row, Boolean(options.scope));
      if (report) {
        report[saved.action] += 1;
        if (saved.published) report.published += 1;
      }
    } catch (error) {
      console.error("[ingest] persistence failed", error instanceof Error ? error.message : "unknown error");
      if (report) {
        report.errors += 1;
        report.status = "partial";
        report.error = "External event persistence failed; reconciliation blocked";
      }
    }
  }

  // Rejected candidates are logged, never silently dropped. Only source-provided
  // public fields are stored — no credentials, no request internals.
  if (rejections.length) {
    const { error } = await admin.from("external_event_rejections").insert(rejections.slice(0, 500));
    if (error) console.error("[ingest] rejection log failed", error.message);
  }

  let retired = 0;
  if (options.scope) {
    for (const adapter of adapters) {
      const report = reports.get(adapter.source);
      const snapshot = results.find((result) => result.source === adapter.source);
      try {
        const lifecycle = await reconcileScopedEvents(admin, {
          city: options.scope.name, source: adapter.source, fromIso, toIso,
          startedAt: startedAt.toISOString(), now: startedAt.toISOString(),
          complete: snapshot?.complete === true && report?.status === "ok" && report.errors === 0 && report.rejected === 0,
          nonempty: Boolean(snapshot?.candidates.length),
          reconcile: options.reconcile === true,
        });
        retired += lifecycle.retired;
      } catch {
        if (report) {
          report.errors += 1;
          report.status = "partial";
          report.error = "Scoped lifecycle failed or anomaly detected; inspect staging before retry";
        }
      }
    }
  } else {
    // Lifecycle: an upcoming row a healthy source stopped listing is retired,
    // never silently left on the Map. Failed sources are excluded so a fetch
    // outage cannot wipe their events.
    const healthySources = [...reports.values()]
      .filter((report) => report.status === "ok")
      .map((report) => report.source);
    if (healthySources.length) {
      const { data } = await admin
        .from("external_events")
        // "stale" is the allowed retired state; the row is kept, just unpublished.
        .update({ status: "stale", is_published: false, updated_at: new Date().toISOString() })
        .in("source", healthySources)
        .eq("status", "active")
        .gt("starts_at", fromIso)
        .lt("last_seen_at", startedAt.toISOString())
        .select("id");
      retired = data?.length ?? 0;
    }

    // Anything already over is marked ended so queries stay cheap.
    await admin
      .from("external_events")
      .update({ status: "ended", is_published: false, updated_at: new Date().toISOString() })
      .eq("status", "active")
      .lt("starts_at", new Date(startedAt.getTime() - 2 * 86_400_000).toISOString());

  }

  const finishedAt = new Date();
  const sources = [...reports.values()];
  const audit = await admin.from("external_ingestion_runs").insert(
    sources.map((report) => ({
      source: report.source,
      started_at: startedAt.toISOString(),
      finished_at: finishedAt.toISOString(),
      status: report.status,
      fetched_count: report.fetched,
      inserted_count: report.inserted,
      updated_count: report.updated,
      deduped_count: report.deduped,
      skipped_count: report.skipped,
      published_count: report.published,

      error_count: report.errors,
      error_summary: report.error ?? null,
    })),
  );

  if (options.scope && audit.error) throw new Error("Staging audit write failed");

  return {
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    sources,
    retired,
  };
}
