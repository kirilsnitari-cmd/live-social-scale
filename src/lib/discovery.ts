/**
 * City discovery data for Overview.
 *
 * Overview answers "what is worth doing?", so everything here is scoped to the
 * one active city world (aliases and suburbs normalized in `city-scope`) and
 * ordered by time-to-action: happening now, today, this week. Live people are
 * counted only — the map remains the only surface that shows where they are.
 */
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { eventPhase, type EventPhase } from "@/lib/agenda";
import { CITY_DISCOVERY_OR, isActiveEvent, notEndedOrFilter } from "@/lib/event-scope";
import { cityOrFilter, type CityScope } from "@/lib/city-scope";
import { resolveAvatars } from "@/lib/avatar";
import { cityBoundingBox, distanceMeters, isWithinCityView } from "@/lib/geo";
import { policy } from "@/lib/policy";
import { eventCoverSrc, fetchEventCommunities } from "@/lib/event-community";

export type DiscoveryEvent = {
  id: string;
  name: string;
  place: string;
  city: string | null;
  starts_at: string;
  ends_at: string | null;
  community_id: string | null;
  /** Real coordinates only — never invented (used for distance ranking). */
  lat: number | null;
  lng: number | null;
  /** Signed, renderable cover (event cover, community cover as fallback). */
  cover_src: string | null;
  going: number;
  phase: EventPhase;
};


export const discoveryKey = (scope: CityScope | null) => [
  "discovery",
  "city",
  scope?.canonical ?? null,
];

/**
 * Public, active events in the city that have not finished yet, with a real
 * attendance count. One query feeds every "in the city" section so the numbers
 * can never disagree between blocks.
 */
export function useCityEvents(scope: CityScope | null) {
  return useQuery({
    queryKey: discoveryKey(scope),
    staleTime: 30_000,
    queryFn: async (): Promise<DiscoveryEvent[]> => {
      let query = supabase
        .from("events")
        .select(
          "id, name, place, city, starts_at, ends_at, status, community_id, cover_url, lat, lng",
        )

        .eq("visibility", "public")
        .eq("status", "active")
        // Community-only events stay inside their community and never reach
        // city discovery. Personal events are always city-wide.
        .or(CITY_DISCOVERY_OR)
        // Shared "has not ended yet" semantics, including rows with no `ends_at`.
        .or(notEndedOrFilter())
        .order("starts_at", { ascending: true })
        .limit(60);
      const filter = cityOrFilter(scope);
      if (filter) query = query.or(filter);
      const { data, error } = await query;
      if (error) throw error;

      const rows = data ?? [];
      if (!rows.length) return [];

      // Attendance in one round trip, then folded into each event.
      const { data: participants } = await supabase
        .from("event_participants")
        .select("event_id, status")
        .in(
          "event_id",
          rows.map((row) => row.id),
        )
        .eq("status", "going");

      const going = new Map<string, number>();
      for (const row of participants ?? [])
        going.set(row.event_id, (going.get(row.event_id) ?? 0) + 1);

      // Covers reuse the shared fallback order: event cover, community cover.
      const [communities, covers] = await Promise.all([
        fetchEventCommunities(rows.map((row) => row.community_id)),
        resolveAvatars(rows.map((row) => row.cover_url)),
      ]);

      const now = Date.now();
      return rows
        .map((row) => ({
          ...row,
          cover_src: eventCoverSrc(
            (row.cover_url ? covers.get(row.cover_url) : null) ?? null,
            row.community_id ? communities.get(row.community_id) : null,
          ),
          going: going.get(row.id) ?? 0,
          phase: eventPhase(row),
        }))
        .filter((event) => isActiveEvent(event, now));
    },
  });
}

/**
 * How many people are live in this city world right now (count only).
 *
 * Scoped to the active city: the count must describe the city the user is
 * looking at, not every Live row RLS happens to expose. Scoping uses the
 * approximate coordinates only — exact positions are never read here.
 */
export function useCityLiveCount(scope: CityScope | null, center?: { lat: number; lng: number }) {
  return useQuery({
    queryKey: [
      "discovery",
      "live-count",
      scope?.canonical ?? null,
      center ? Math.round(center.lat * 100) / 100 : null,
      center ? Math.round(center.lng * 100) / 100 : null,
    ],
    staleTime: 30_000,
    queryFn: async () => {
      const box = center ? cityBoundingBox(center, policy.map.cityRadiusM) : null;
      let query = supabase
        .from("live_statuses")
        .select("id, approx_lat, approx_lng")
        // Global city discovery counts global Live only — community-scoped
        // Live stays inside its community.
        .is("community_id", null)
        .eq("is_active", true)
        .gt("expires_at", new Date().toISOString());
      // Bounding box before the limit, so a busy city is never truncated away.
      if (box)
        query = query
          .gte("approx_lat", box.minLat)
          .lte("approx_lat", box.maxLat)
          .gte("approx_lng", box.minLng)
          .lte("approx_lng", box.maxLng);
      const { data, error } = await query.limit(200);
      if (error) throw error;
      // Only statuses with a usable approximate point can be "out there" on the map.
      const rows = (data ?? []).filter((row) => row.approx_lat != null && row.approx_lng != null);
      if (!center) return rows.length;
      // Exact circular city check mirrors the map's own scoping.
      return rows.filter((row) =>
        isWithinCityView(
          { lat: row.approx_lat as number, lng: row.approx_lng as number },
          center,
          policy.map.cityRadiusM,
        ),
      ).length;
    },
  });
}

/** Time buckets used by Overview: today (local day) and the rest of the week. */
export function bucketEvents(events: DiscoveryEvent[], now = Date.now()) {
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const endOfWeek = new Date(now + 7 * 24 * 60 * 60 * 1000);

  const nowList: DiscoveryEvent[] = [];
  const today: DiscoveryEvent[] = [];
  const week: DiscoveryEvent[] = [];

  for (const event of events) {
    const starts = new Date(event.starts_at).getTime();
    if (event.phase === "live" || event.phase === "soon") nowList.push(event);
    else if (starts <= endOfToday.getTime()) today.push(event);
    else if (starts <= endOfWeek.getTime()) week.push(event);
  }

  return { now: nowList, today, week };
}

/**
 * Live people in the city, as *intentions* — never as a people directory.
 *
 * Scope is identical to the global map layer: global Live only
 * (`community_id IS NULL`), still active, inside the city box, and read through
 * the approximate coordinates only. Community Live never leaves its community,
 * and hidden profiles are already filtered by RLS on `live_statuses`.
 */
export type DiscoveryLivePerson = {
  /** Live status id (never a stable person handle). */
  id: string;
  userId: string;
  name: string | null;
  avatar: string | null;
  intention: string;
  category: string | null;
  interests: string[];
  startedAt: string;
  /** Approximate distance from the city/viewer centre, when known. */
  distanceM: number | null;
};

export function useCityLivePeople(
  scope: CityScope | null,
  center?: { lat: number; lng: number },
  // Live rows are authenticated-only by policy: never ask as a signed-out visitor.
  enabled = true,
) {
  return useQuery({
    queryKey: [
      "discovery",
      "live-people",
      scope?.canonical ?? null,
      center ? Math.round(center.lat * 100) / 100 : null,
      center ? Math.round(center.lng * 100) / 100 : null,
    ],
    enabled,
    staleTime: 20_000,
    queryFn: async (): Promise<DiscoveryLivePerson[]> => {
      const box = center ? cityBoundingBox(center, policy.map.cityRadiusM) : null;
      let query = supabase
        .from("live_statuses")
        .select("id, user_id, intention, category, approx_lat, approx_lng, started_at")
        .is("community_id", null)
        .eq("is_active", true)
        .gt("expires_at", new Date().toISOString());
      if (box)
        query = query
          .gte("approx_lat", box.minLat)
          .lte("approx_lat", box.maxLat)
          .gte("approx_lng", box.minLng)
          .lte("approx_lng", box.maxLng);
      const { data, error } = await query.order("created_at", { ascending: false }).limit(40);
      if (error) throw error;

      const rows = (data ?? []).filter((row) => row.approx_lat != null && row.approx_lng != null);
      if (!rows.length) return [];

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url, interests")
        .in("id", [...new Set(rows.map((row) => row.user_id))]);
      const byId = new Map((profiles ?? []).map((row) => [row.id, row] as const));
      const avatars = await resolveAvatars((profiles ?? []).map((row) => row.avatar_url));

      return rows.map((row) => {
        const profile = byId.get(row.user_id);
        return {
          id: row.id,
          userId: row.user_id,
          name: profile?.display_name ?? null,
          avatar: (profile?.avatar_url ? avatars.get(profile.avatar_url) : null) ?? null,
          intention: String(row.intention ?? ""),
          category: row.category ?? null,
          interests: profile?.interests ?? [],
          startedAt: row.started_at,
          distanceM: center
            ? Math.round(
                distanceMeters(
                  { lat: row.approx_lat as number, lng: row.approx_lng as number },
                  center,
                ),
              )
            : null,
        };
      });
    },
  });
}
