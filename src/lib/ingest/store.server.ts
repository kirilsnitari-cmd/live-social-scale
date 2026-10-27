import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { SOURCE_AUTHORITY, type ExternalSource } from "./types.ts";

type Admin = SupabaseClient<Database>;
type Write = Database["public"]["Tables"]["external_events"]["Insert"];
type Ref = { source: string; sourceEventId: string; sourceUrl: string; [key: string]: unknown };

function refsOf(value: unknown): Ref[] {
  return Array.isArray(value) ? value.filter((r): r is Ref => Boolean(r && typeof r === "object"
    && typeof r.source === "string" && typeof r.sourceEventId === "string" && typeof r.sourceUrl === "string")) : [];
}
function mergeRefs(...lists: Ref[][]): Ref[] {
  const result = new Map<string, Ref>();
  for (const ref of lists.flat()) {
    const key = JSON.stringify([ref.source, ref.sourceEventId]);
    const previous = result.get(key);
    if (typeof previous?.observedAt === "string" && typeof ref.observedAt === "string"
        && Date.parse(ref.observedAt) < Date.parse(previous.observedAt)) continue;
    result.set(key, ref);
  }
  return [...result.values()];
}

/** Shared persistence for normal ingestion and isolated Moscow staging.
 * Caller holds external_ingest_acquire. Every read/write error is surfaced.
 */
export async function storeExternalGroup(admin: Admin, row: Write, strictIdentity = false) {
  const select = "id,source,source_event_id,source_url,source_refs,city,source_updated_at";
  const direct = await admin.from("external_events").select(select)
    .eq("source", row.source).eq("source_event_id", row.source_event_id).maybeSingle();
  if (direct.error) throw new Error("External event identity lookup failed");
  let existing = direct.data;
  const incomingRefs = refsOf(row.source_refs);
  // A source can cease being the primary after a higher-authority merge. Its
  // identity must still find the same UUID on subsequent edits/cancellations.
  if (!existing) {
    for (const ref of incomingRefs) {
      const found = await admin.from("external_events").select(select)
        .contains("source_refs", [{ source: ref.source, sourceEventId: ref.sourceEventId }]).maybeSingle();
      if (found.error) throw new Error("External event provenance lookup failed");
      if (found.data) { existing = found.data; break; }
    }
  }
  if (!existing) {
    const found = await admin.from("external_events").select(select).eq("fingerprint", row.fingerprint).maybeSingle();
    if (found.error) throw new Error("External event fingerprint lookup failed");
    existing = found.data;
  }
  if (existing && existing.city !== row.city) throw new Error("External identity belongs to another city");
  if (strictIdentity && existing?.source === row.source && existing.source_event_id !== row.source_event_id
      && !refsOf(existing.source_refs).some((r) => r.source === row.source && r.sourceEventId === row.source_event_id)) {
    throw new Error("Distinct native sessions share a fingerprint; manual review required");
  }
  const refs = mergeRefs(existing ? [
    { source: existing.source, sourceEventId: existing.source_event_id, sourceUrl: existing.source_url },
    ...refsOf(existing.source_refs),
  ] : [], incomingRefs);
  const authority = (source: string) => SOURCE_AUTHORITY[source as ExternalSource] ?? 0;
  const previousObservation = refsOf(existing?.source_refs).find((r) => r.source === row.source && r.sourceEventId === row.source_event_id)?.observedAt;
  const observation = incomingRefs.find((r) => r.source === row.source && r.sourceEventId === row.source_event_id)?.observedAt;
  const older = (existing?.source === row.source && existing.source_updated_at && row.source_updated_at
    && Date.parse(row.source_updated_at) < Date.parse(existing.source_updated_at))
    || (typeof previousObservation === "string" && typeof observation === "string"
      && Date.parse(observation) < Date.parse(previousObservation));
  const lowerAuthority = existing && existing.source !== row.source && authority(existing.source) >= authority(row.source);
  const payload = existing && (older || lowerAuthority)
    ? { source_refs: refs, last_seen_at: row.last_seen_at, updated_at: row.updated_at }
    : { ...row, source_refs: refs };
  // JSON values are only public source provenance; the cast adapts the generated
  // Supabase Json union without widening the rest of the database write type.
  const write = payload as Write;
  if (existing) {
    const result = await admin.from("external_events").update(write).eq("id", existing.id);
    if (result.error) throw new Error("External event update failed");
    return { action: "updated" as const, published: !older && !lowerAuthority && row.is_published === true };
  }
  const result = await admin.from("external_events").insert({ ...write, first_seen_at: row.first_seen_at ?? row.last_seen_at });
  if (result.error) throw new Error("External event insert failed");
  return { action: "inserted" as const, published: row.is_published === true };
}
