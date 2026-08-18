/**
 * The living layer of a community.
 *
 * A live status is never duplicated per surface: the very same row is read here
 * filtered by `community_id`, which is exactly how the global map reads it
 * without a filter. One status, several layers.
 */
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";
import type { MapMarker } from "@/lib/geo";

export const communityLiveKey = (communityId: string | null | undefined) => [
  "community",
  "live",
  communityId ?? null,
];

/** Live members of a community, as map markers (approximate positions only). */
export function useCommunityLive(communityId: string | null | undefined) {
  return useQuery({
    queryKey: communityLiveKey(communityId),
    enabled: Boolean(communityId),
    staleTime: 20_000,
    refetchInterval: 45_000,
    queryFn: async (): Promise<MapMarker[]> => {
      const nowIso = new Date().toISOString();
      const { data: statuses, error } = await supabase
        .from("live_statuses")
        .select("id, user_id, intention, category, expires_at, approx_lat, approx_lng, is_demo")
        .eq("community_id", communityId!)
        .eq("is_active", true)
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;

      const rows = (statuses ?? []).filter((r) => r.approx_lat != null && r.approx_lng != null);
      if (!rows.length) return [];

      const ids = [...new Set(rows.map((r) => r.user_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url, bio, interests")
        .in("id", ids);
      const avatars = await resolveAvatars((profiles ?? []).map((p) => p.avatar_url));
      const byId = new Map((profiles ?? []).map((p) => [p.id, p] as const));

      return rows.map((row) => {
        const profile = byId.get(row.user_id);
        const [activity, intention] = String(row.intention ?? "").split(" · ");
        return {
          id: row.id,
          kind: "person" as const,
          title: profile?.display_name ?? "Участник",
          activity: row.category ?? activity ?? "Live-намерение",
          intention: intention ?? row.intention ?? "",
          accent: "live" as const,
          image: (profile?.avatar_url ? avatars.get(profile.avatar_url) : null) ?? null,
          expiresAt: row.expires_at,
          interests: profile?.interests ?? [],
          bio: profile?.bio ?? null,
          userId: row.user_id,
          isDemo: Boolean(row.is_demo),
          lat: row.approx_lat as number,
          lng: row.approx_lng as number,
        };
      });
    },
  });
}

export type CommunityEventRow = {
  id: string;
  name: string;
  place: string;
  city: string | null;
  starts_at: string;
  ends_at: string | null;
  capacity: number | null;
  lat: number | null;
  lng: number | null;
};

/** Upcoming (and currently running) events attached to this community. */
export function useCommunityEvents(communityId: string | null | undefined) {
  return useQuery({
    queryKey: ["community", "events", communityId ?? null],
    enabled: Boolean(communityId),
    queryFn: async (): Promise<CommunityEventRow[]> => {
      const { data, error } = await supabase
        .from("events")
        .select("id, name, place, city, starts_at, ends_at, capacity, lat, lng")
        .eq("community_id", communityId!)
        .gt("ends_at", new Date().toISOString())
        .order("starts_at", { ascending: true })
        .limit(10);
      if (error) throw error;
      return (data ?? []) as CommunityEventRow[];
    },
  });
}

export type MyCommunity = { id: string; name: string; category: string | null };

/** Communities the signed-in user can publish a live status into. */
export function useMyCommunities(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["communities", "mine", userId ?? null],
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: async (): Promise<MyCommunity[]> => {
      const [memberships, owned] = await Promise.all([
        supabase
          .from("community_members")
          .select("community_id, status")
          .eq("user_id", userId!)
          .eq("status", "member"),
        supabase.from("communities").select("id, name, category").eq("owner_id", userId!),
      ]);

      const ids = (memberships.data ?? []).map((r) => r.community_id);
      const joined = ids.length
        ? ((
            await supabase.from("communities").select("id, name, category").in("id", ids)
          ).data ?? [])
        : [];

      const byId = new Map<string, MyCommunity>();
      for (const row of [...(owned.data ?? []), ...joined]) byId.set(row.id, row as MyCommunity);
      return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}
