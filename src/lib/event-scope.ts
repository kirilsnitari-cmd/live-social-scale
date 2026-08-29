/**
 * One definition of an "active" event, shared by every discovery surface.
 *
 * Before this module the global map, the community schedule, Overview and the
 * agenda each had a slightly different predicate: some forgot `status`, some
 * used `ends_at > now` (silently dropping every row without an end time), some
 * used an arbitrary 12h horizon. That made the same event appear on one surface
 * and vanish on another.
 *
 * Semantics (never changes the event state machine):
 *  - ACTIVE DISCOVERY  = status = 'active' AND effective end is still ahead.
 *  - effective end      = ends_at, or starts_at + EVENT_FALLBACK_DURATION_MS.
 *  - CITY DISCOVERY additionally = visibility = 'public'
 *                                  AND (community_id IS NULL OR show_in_city).
 *
 * RLS is never used as an active-state filter: a host may legitimately read
 * their own cancelled, private or community-only rows, and management access is
 * not city discovery.
 */
import { EVENT_FALLBACK_DURATION_MS, eventEndsAtMs } from "@/lib/agenda";

/** Row shape every predicate below needs. */
export type EventActivityRow = {
  starts_at: string;
  ends_at?: string | null;
  status?: string | null;
};

/**
 * Earliest `starts_at` a row without `ends_at` may have and still be running.
 * Anything that started before this floor is over under fallback semantics.
 */
export function fallbackStartFloorIso(now = Date.now()) {
  return new Date(now - EVENT_FALLBACK_DURATION_MS).toISOString();
}

/**
 * PostgREST `or` filter for "has not ended yet", honouring the shared fallback
 * duration for rows with a null `ends_at`.
 */
export function notEndedOrFilter(now = Date.now()) {
  const nowIso = new Date(now).toISOString();
  return `ends_at.gt.${nowIso},and(ends_at.is.null,starts_at.gt.${fallbackStartFloorIso(now)})`;
}

/** City-discovery `or` filter: personal events, or community events shared with the city. */
export const CITY_DISCOVERY_OR = "community_id.is.null,show_in_city.is.true";

/** Minimal shape of the query builders we chain on (avoids generic soup). */
type Filterable<T> = {
  eq: (column: string, value: unknown) => T;
  or: (filter: string) => T;
};

/** status = 'active' AND not ended yet. Use on every discovery query. */
export function applyActiveEvents<T extends Filterable<T>>(query: T, now = Date.now()): T {
  return query.eq("status", "active").or(notEndedOrFilter(now));
}

/**
 * City-level discovery: public events only, and community events only when the
 * community explicitly shares them with the city.
 */
export function applyCityDiscovery<T extends Filterable<T>>(query: T): T {
  return query.eq("visibility", "public").or(CITY_DISCOVERY_OR);
}

/** Client-side mirror of `applyActiveEvents` — the final guard before render. */
export function isActiveEvent(row: EventActivityRow, now = Date.now()): boolean {
  if ((row.status ?? "active") !== "active") return false;
  const end = eventEndsAtMs(row);
  return Number.isFinite(end) && end > now;
}

/** Client-side mirror of `applyCityDiscovery`. */
export function isCityDiscoverable(row: {
  visibility?: string | null;
  community_id?: string | null;
  show_in_city?: boolean | null;
}): boolean {
  if ((row.visibility ?? "public") !== "public") return false;
  if (row.community_id == null) return true;
  return row.show_in_city === true;
}
