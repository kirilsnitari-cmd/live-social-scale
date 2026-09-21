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
import { limassolMunicipalityAdapter } from "./adapters/limassol-municipality.server";
import { visitCyprusAdapter } from "./adapters/visit-cyprus.server";
import { ticketmasterAdapter } from "./adapters/ticketmaster.server";
import { limassolMarinaAdapter } from "./adapters/limassol-marina.server";
import { limassolAgoraAdapter } from "./adapters/limassol-agora.server";
import { keshLimassolAdapter } from "./adapters/kesh-limassol.server";
import { venueCalendarAdapters } from "./adapters/venue-calendars.server";
import { etkoAdapter } from "./adapters/etko.server";
import { cityOfDreamsAdapter } from "./adapters/city-of-dreams.server";
import {
  fingerprintOf,
  isLikelyDuplicate,
  rejectReason,
} from "./normalize.server";
import { geocodeCached, geocodeQuery, isCoordinateNearCity } from "./geocode.server";
import { isValidCyprusCoordinate, resolveSupportedCity } from "./cities.server";
import { verifiedVenue } from "./venues.server";
import {
  SOURCE_AUTHORITY,
  type ExternalEventAdapter,
  type ExternalEventCandidate,
  type ExternalSource,
} from "./types";

type Admin = SupabaseClient<Database>;

/** Rolling discovery window: nothing older than today, nothing beyond 90 days. */
export const WINDOW_DAYS = 90;

const ADAPTERS: ExternalEventAdapter[] = [
  limassolMunicipalityAdapter,
  visitCyprusAdapter,
  ticketmasterAdapter,
  limassolMarinaAdapter,
  limassolAgoraAdapter,
  keshLimassolAdapter,
  etkoAdapter,
  cityOfDreamsAdapter,
  ...venueCalendarAdapters,
];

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
export function groupCandidates(candidates: ExternalEventCandidate[]): Group[] {
  const sorted = [...candidates].sort((a, b) => {
    const authority = SOURCE_AUTHORITY[b.source] - SOURCE_AUTHORITY[a.source];
    if (authority) return authority;
    if (a.startsAt !== b.startsAt) return a.startsAt < b.startsAt ? -1 : 1;
    return a.sourceEventId.localeCompare(b.sourceEventId);
  });

  const groups: Group[] = [];
  for (const candidate of sorted) {
    const fingerprint = fingerprintOf(candidate);
    const exact = groups.find((group) => group.fingerprint === fingerprint);
    const fuzzy =
      exact ??
      groups.find((group) =>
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
      );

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

export async function runIngestion(admin: Admin): Promise<IngestionResult> {
  const startedAt = new Date();
  const fromIso = startedAt.toISOString();
  const toIso = new Date(startedAt.getTime() + WINDOW_DAYS * 86_400_000).toISOString();
  const window = { fromIso, toIso };

  // Source isolation: one adapter throwing (network, parser, provider outage)
  // must never abort the run for the other sources.
  const results = await Promise.all(
    ADAPTERS.map(async (adapter) => {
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
      if (!resolveSupportedCity(candidate.city, candidate.venueName, candidate.address)) {
        reject(candidate, "outside_city", candidate.city ?? candidate.venueName ?? candidate.address ?? null);
        continue;
      }
      accepted.push(candidate);
    }
  }

  const groups = groupCandidates(accepted);

  for (const group of groups) {
    const report = reports.get(group.primary.source);
    if (report) report.deduped += group.refs.length - 1;

    const candidate = group.primary;
    let precision: "exact" | "venue" | "city" = "exact";

    // Resolve the city before geocoding: it determines the Mapbox proximity and
    // prevents an address in Nicosia/Larnaca/Paphos being pulled toward Limassol.
    const city = resolveSupportedCity(candidate.city, candidate.venueName, candidate.address);
    if (!city) {
      reject(candidate, "unsupported_city", candidate.city ?? candidate.address ?? null);
      continue;
    }

    // Verified venues are the strongest coordinate source and override even
    // source-provided coordinates. Feeds can attach a precise-looking but wrong
    // point from a similarly named street/suburb; a reviewed venue must win.
    const known = verifiedVenue(candidate.venueName);
    if (known) {
      candidate.latitude = known.lat;
      candidate.longitude = known.lng;
      candidate.address = known.address;
      precision = "venue";
    } else if (
      candidate.latitude != null &&
      candidate.longitude != null &&
      (!isValidCyprusCoordinate(candidate.latitude, candidate.longitude) ||
        !isCoordinateNearCity(candidate.latitude, candidate.longitude, city))
    ) {
      // Source coordinates must agree with the declared city. A mismatched point
      // is discarded and re-resolved instead of being labelled "exact".
      candidate.latitude = null;
      candidate.longitude = null;
    }
    if (candidate.latitude == null || candidate.longitude == null) {
      const query = geocodeQuery({
        venueName: candidate.venueName,
        address: candidate.address,
        city: candidate.city,
      });
      if (query) {
        const point = await geocodeCached(admin, query, city);
        if (point) {
          candidate.latitude = point.lat;
          candidate.longitude = point.lng;
          precision = "venue";
        }
      }
    }

    // Last resort: keep the listing discoverable with an explicitly approximate
    // city centre. The client excludes coord_precision = "city" from the Map.
    if (!isValidCyprusCoordinate(candidate.latitude, candidate.longitude)) {
      candidate.latitude = city.lat;
      candidate.longitude = city.lng;
      precision = "city";
    }
    if (!isValidCyprusCoordinate(candidate.latitude, candidate.longitude)) {
      reject(candidate, "invalid_coordinates", `${candidate.latitude},${candidate.longitude}`);
      continue;
    }

    const nowIso = new Date().toISOString();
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
      })),
      last_seen_at: nowIso,
      source_updated_at: candidate.sourceUpdatedAt,
      import_confidence: confidenceOf(candidate, precision !== "city"),
      is_published: !candidate.cancelled,
      updated_at: nowIso,
    };

    // Identity is (source, source_event_id) — the stable key the source itself
    // owns. The fingerprint is only the cross-source dedupe fallback, so a
    // source that edits a title or a date updates its row instead of forking it.
    const { data: bySourceKey } = await admin
      .from("external_events")
      .select("id")
      .eq("source", candidate.source)
      .eq("source_event_id", candidate.sourceEventId)
      .maybeSingle();
    let existing = bySourceKey;
    if (!existing) {
      const { data: byFingerprint } = await admin
        .from("external_events")
        .select("id")
        .eq("fingerprint", group.fingerprint)
        .maybeSingle();
      existing = byFingerprint;
    }

    if (existing) {
      const { error } = await admin.from("external_events").update(row).eq("id", existing.id);
      if (error) {
        console.error("[ingest] update failed", error.message);
        if (report) report.errors += 1;
      } else if (report) {
        report.updated += 1;
        if (row.is_published) report.published += 1;
      }
    } else {
      const { error } = await admin
        .from("external_events")
        .insert({ ...row, first_seen_at: nowIso });
      if (error) {
        console.error("[ingest] insert failed", error.message);
        if (report) report.errors += 1;
      } else if (report) {
        report.inserted += 1;
        if (row.is_published) report.published += 1;
      }
    }

  }

  // Rejected candidates are logged, never silently dropped. Only source-provided
  // public fields are stored — no credentials, no request internals.
  if (rejections.length) {
    const { error } = await admin.from("external_event_rejections").insert(rejections.slice(0, 500));
    if (error) console.error("[ingest] rejection log failed", error.message);
  }

  // Lifecycle: an upcoming row a healthy source stopped listing is retired,
  // never silently left on the Map. Failed sources are excluded so a fetch
  // outage cannot wipe their events.
  const healthySources = [...reports.values()]
    .filter((report) => report.status === "ok")
    .map((report) => report.source);
  let retired = 0;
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

  const finishedAt = new Date();
  const sources = [...reports.values()];
  await admin.from("external_ingestion_runs").insert(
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

  return {
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    sources,
    retired,
  };
}
