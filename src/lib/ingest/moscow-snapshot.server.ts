import { createHash } from "node:crypto";
import { EXTERNAL_SOURCES, type ExternalEventAdapter, type ExternalEventCandidate, type ExternalSource } from "./types.ts";
import { MOSCOW_SCOPE, coordinateInScope } from "./moscow-scope.server.ts";
import { rejectReason } from "./normalize.server.ts";

type RecordValue = Record<string, unknown>;
function object(value: unknown): RecordValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid snapshot object");
  return value as RecordValue;
}
function text(value: unknown, max = 500): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error("Invalid snapshot text");
  return value.trim();
}
function nullableText(value: unknown, max = 1500): string | null {
  if (value == null || value === "") return null;
  return text(value, max);
}
function instant(value: unknown): string {
  const raw = text(value, 64);
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(raw) || !Number.isFinite(Date.parse(raw))) throw new Error("Invalid timezone-aware instant");
  return new Date(raw).toISOString();
}
const CATEGORIES: Record<string, string> = {
  tennis: "sports", padel: "sports", sports: "sports", music: "music",
  theater: "art", cinema: "culture", arts: "art", food: "food",
  community: "community", education: "workshop", outdoors: "outdoor", other: "other",
};
export type SnapshotPlan = {
  adapters: ExternalEventAdapter[];
  window: { fromIso: string; toIso: string };
  total: number;
  complete: boolean;
};

/** First beta source is explicit; registering future feeds requires code review. */
export function approvedMoscowSources(value: string | undefined): ExternalSource[] {
  const names: unknown = JSON.parse(value ?? "[]");
  if (!Array.isArray(names) || !names.length || names.length !== new Set(names).size
      || names.some((name) => name !== "kudago" || !EXTERNAL_SOURCES.includes(name))) {
    throw new Error("Configure reviewed Moscow staging sources");
  }
  return names as ExternalSource[];
}

/** Revalidate the entire batch before obtaining a DB client or making any writes. */
export function snapshotPlan(input: unknown, approved: ExternalSource[], now = new Date()): SnapshotPlan {
  const snapshot = object(input);
  if (snapshot.schema_version !== 2 || snapshot.city !== "Moscow" || snapshot.publishable !== false) {
    throw new Error("Expected collection-only Moscow snapshot v2");
  }
  const generated = instant(snapshot.generated_at);
  const age = now.getTime() - Date.parse(generated);
  if (age < -60_000 || age > 60 * 60_000) throw new Error("Snapshot is stale or from the future");
  const window = object(snapshot.window);
  const fromIso = instant(window.from), toIso = instant(window.to);
  if (fromIso !== generated || Date.parse(toIso) <= Date.parse(fromIso)
      || Date.parse(toIso) - Date.parse(fromIso) > 30 * 86_400_000) throw new Error("Invalid snapshot window");
  if (!Array.isArray(snapshot.sources) || !snapshot.sources.length
      || !Array.isArray(snapshot.events) || snapshot.events.length > 100) throw new Error("Invalid or oversized staging batch");
  const reports = new Map<ExternalSource, { complete: boolean; fetched: number; rejected: number; accepted: number }>();
  for (const item of snapshot.sources) {
    const r = object(item), source = text(r.source) as ExternalSource;
    if (!approved.includes(source) || reports.has(source)) throw new Error("Unapproved or repeated source");
    if (!["ok", "partial", "failed"].includes(String(r.status)) || typeof r.complete !== "boolean") throw new Error("Invalid source report");
    for (const key of ["fetched", "accepted", "rejected", "deduplicated"]) {
      if (!Number.isSafeInteger(r[key]) || Number(r[key]) < 0 || Number(r[key]) > 5001) throw new Error("Invalid source count");
    }
    const complete = r.complete === true && r.status === "ok" && r.rejected === 0
      && r.fetched === Number(r.accepted) + Number(r.deduplicated);
    if (r.complete === true && !complete) throw new Error("Inconsistent complete source report");
    reports.set(source, { complete, fetched: Number(r.fetched), accepted: Number(r.accepted), rejected: Number(r.rejected) });
  }
  const candidates = new Map<ExternalSource, ExternalEventCandidate[]>();
  const ids = new Set<string>();
  for (const item of snapshot.events) {
    const e = object(item), source = text(e.source) as ExternalSource;
    if (!reports.has(source) || !approved.includes(source)) throw new Error("Event has an unapproved source");
    if (e.import_status !== "pending_review" || e.coord_precision !== "unknown") throw new Error("Collector trust boundary changed");
    const native = text(e.source_event_id), occurrence = nullableText(e.occurrence_id, 500);
    const stable = createHash("sha256").update(JSON.stringify([source, native, occurrence])).digest("hex");
    if (e.external_id !== stable || ids.has(stable)) throw new Error("Invalid or duplicate native identity");
    ids.add(stable);
    const sourceUrl = new URL(text(e.url, 2048));
    if (sourceUrl.protocol !== "https:" || sourceUrl.username || sourceUrl.password || sourceUrl.port
        || sourceUrl.hostname !== "kudago.com") throw new Error("Unapproved source URL");
    const startsAt = instant(e.start_at), endsAt = e.end_at == null ? null : instant(e.end_at);
    if (Date.parse(startsAt) > Date.parse(toIso) || (endsAt && Date.parse(endsAt) < Date.parse(startsAt))
        || Date.parse(endsAt ?? startsAt) <= now.getTime()) throw new Error("Event is outside its active window");
    if (typeof e.latitude !== "number" || typeof e.longitude !== "number"
        || !coordinateInScope(e.latitude, e.longitude, MOSCOW_SCOPE)) throw new Error("Event is outside Moscow");
    if (typeof e.cancelled !== "boolean" || typeof e.category !== "string" || !Object.hasOwn(CATEGORIES, e.category)) throw new Error("Invalid event status/category");
    const candidate: ExternalEventCandidate = {
      source, sourceEventId: stable, nativeSourceEventId: native, sourceOccurrenceId: occurrence, sourceUrl: sourceUrl.toString(),
      observedAt: generated,
      title: text(e.title, 300), description: nullableText(e.description),
      startsAt, endsAt, timezone: "Europe/Moscow", isAllDay: false,
      venueName: nullableText(e.venue_name, 300), address: text(e.address, 300), city: "Moscow",
      latitude: e.latitude, longitude: e.longitude, category: CATEGORIES[e.category],
      imageUrl: null, priceMin: null, priceMax: null, currency: null, isFree: null,
      sourceUpdatedAt: e.source_updated_at == null ? null : instant(e.source_updated_at),
      cancelled: e.cancelled,
    };
    if (rejectReason(candidate, { fromIso, toIso })) throw new Error("Event failed the shared quality gate");
    candidates.set(source, [...(candidates.get(source) ?? []), candidate]);
  }
  const adapters: ExternalEventAdapter[] = [];
  for (const [source, report] of reports) {
    const rows = candidates.get(source) ?? [];
    if (rows.length !== report.accepted) throw new Error("Snapshot rows do not match source counts");
    adapters.push({ source, run: async () => ({
      source, candidates: rows, skipped: report.rejected, complete: report.complete,
      ...(!report.complete ? { error: "Incomplete source snapshot; reconciliation disabled" } : {}),
    }) });
  }
  return { adapters, window: { fromIso, toIso }, total: snapshot.events.length,
    complete: [...reports.values()].every((r) => r.complete && r.accepted > 0) };
}
