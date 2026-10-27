import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { eventEndsAtMs } from "../event-time.ts";

type Admin = SupabaseClient<Database>;
type Scope = {
  city: string; source: string; fromIso: string; toIso: string;
  startedAt: string; now: string; complete: boolean; nonempty: boolean; reconcile: boolean;
};
/** No global retirement: a failed/empty/partial source can only expire rows by time.
 * Multi-source rows need reconciliation of all their owners; preserve them here.
 */
export async function reconcileScopedEvents(admin: Admin, scope: Scope) {
  const found = await admin.from("external_events")
    .select("id,starts_at,ends_at,last_seen_at,source_refs")
    .eq("city", scope.city).eq("source", scope.source).eq("status", "active")
    .lte("starts_at", scope.toIso).limit(501);
  if (found.error) throw new Error("Scoped lifecycle read failed");
  const rows = found.data ?? [];
  if (rows.length > 500) throw new Error("Lifecycle window exceeds staging safety limit");
  if (scope.reconcile && rows.some((r) => Array.isArray(r.source_refs) && r.source_refs.some((ref) =>
    ref && typeof ref === "object" && !Array.isArray(ref) && ref.source === scope.source
      && typeof ref.observedAt === "string" && Date.parse(ref.observedAt) > Date.parse(scope.fromIso)
  ))) throw new Error("Older snapshot cannot reconcile newer source observations");
  const ended = rows.filter((r) => eventEndsAtMs(r) <= Date.parse(scope.now)).map((r) => r.id);
  let retired: string[] = [];
  if (scope.reconcile && scope.complete && scope.nonempty) {
    const future = rows.filter((r) => r.starts_at >= scope.fromIso && !ended.includes(r.id));
    const missing = future.filter((r) => r.last_seen_at < scope.startedAt && (
      !Array.isArray(r.source_refs) || r.source_refs.every((ref) =>
        ref && typeof ref === "object" && !Array.isArray(ref) && ref.source === scope.source
      )
    ));
    // Empty/anomalous snapshots must never become bulk unpublication.
    if (future.length && missing.length / future.length > 0.25) {
      throw new Error("Missing-event anomaly; reconciliation blocked");
    }
    retired = missing.map((r) => r.id);
  }
  for (const [ids, status] of [[ended, "ended"], [retired, "stale"]] as const) {
    if (!ids.length) continue;
    const result = await admin.from("external_events")
      .update({ status, is_published: false, updated_at: scope.now })
      .in("id", ids).eq("source", scope.source).eq("city", scope.city).eq("status", "active");
    if (result.error) throw new Error("Scoped lifecycle update failed");
  }
  return { ended: ended.length, retired: retired.length };
}
