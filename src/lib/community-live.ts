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
import { myCommunitiesOverviewKey, myManagedCommunitiesKey } from "@/lib/community-keys";
import { isActiveEvent, notEndedOrFilter } from "@/lib/event-scope";
import type { MapMarker } from "@/lib/geo";
import { tSys } from "@/i18n";
import { categoryLabel } from "@/config/liveActivities";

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
          title: profile?.display_name ?? tSys("sys.participant"),
          activity: categoryLabel(row.category) || activity || tSys("sys.liveIntent"),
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
  /** Raw stored cover — storage operations only. */
  cover_url: string | null;
  /** Renderable event cover; the community cover is the caller's fallback. */
  cover_src: string | null;
};

/** Upcoming (and currently running) events attached to this community. */
export function useCommunityEvents(communityId: string | null | undefined) {
  return useQuery({
    queryKey: ["community", "events", communityId ?? null],
    enabled: Boolean(communityId),
    queryFn: async (): Promise<CommunityEventRow[]> => {
      const { data, error } = await supabase
        .from("events")
        .select(
          "id, name, place, city, starts_at, ends_at, capacity, lat, lng, cover_url, status",
        )
        .eq("community_id", communityId!)
        .eq("status", "active")
        // Upcoming *or* currently running, using the shared fallback-duration
        // semantics so a running event without `ends_at` never drops out.
        .or(notEndedOrFilter())
        .order("starts_at", { ascending: true })
        .limit(10);
      if (error) throw error;
      // Cancelled/ended rows are never part of the active schedule.
      const rows = (data ?? []).filter((row) => isActiveEvent(row));
      // One batched signing pass — real event imagery, never a raw path.
      const covers = await resolveAvatars(rows.map((row) => row.cover_url));
      return rows.map((row) => ({
        ...(row as Omit<CommunityEventRow, "cover_src">),
        cover_src: (row.cover_url ? covers.get(row.cover_url) : null) ?? null,
      }));
    },
  });
}


export type OverviewCommunity = {
  id: string;
  name: string;
  slug: string | null;
  category: string | null;
  city: string | null;
  /** Raw stored cover — storage operations only. */
  cover_url: string | null;
  /** Renderable, signed cover URL. */
  cover_src: string | null;
  visibility: string;
  member_count: number;
  /** Optional real map anchor — never invented. */
  lat: number | null;
  lng: number | null;
  /** Relationship of the signed-in user with this community. */
  relation: "owner" | "host" | "member" | "pending";
  /** Nearest upcoming (or running) official event, for the "Next:" line. */
  next: { id: string; name: string; starts_at: string; place: string | null } | null;
};

/**
 * The user's own communities, split into what they manage and what they joined.
 *
 * A community the user owns is read straight from `communities.owner_id`, so it
 * can never disappear from this list because of a visibility policy — RLS
 * always lets an owner read their own row.
 */
export function useMyCommunitiesOverview(userId: string | null | undefined) {
  return useQuery({
    queryKey: myCommunitiesOverviewKey(userId),
    enabled: Boolean(userId),
    staleTime: 30_000,
    queryFn: async (): Promise<{ managing: OverviewCommunity[]; joined: OverviewCommunity[] }> => {
      const columns =
        "id, name, slug, category, city, cover_url, visibility, member_count, lat, lng";
      const [owned, memberships] = await Promise.all([
        supabase.from("communities").select(columns).eq("owner_id", userId!),
        supabase
          .from("community_members")
          .select("community_id, role, status")
          .eq("user_id", userId!),
      ]);

      const rows = new Map<string, OverviewCommunity>();
      const relationById = new Map<string, OverviewCommunity["relation"]>();
      for (const m of memberships.data ?? []) {
        if (m.status === "pending") relationById.set(m.community_id, "pending");
        else if (m.role === "owner") relationById.set(m.community_id, "owner");
        else if (m.role === "host" || m.role === "admin") relationById.set(m.community_id, "host");
        else relationById.set(m.community_id, "member");
      }

      const memberIds = (memberships.data ?? []).map((m) => m.community_id);
      const joinedRows = memberIds.length
        ? ((await supabase.from("communities").select(columns).in("id", memberIds)).data ?? [])
        : [];

      const allRows = [...(owned.data ?? []), ...joinedRows];
      // Batched cover signing: no per-card request waterfall.
      const covers = await resolveAvatars(allRows.map((row) => row.cover_url));

      for (const row of allRows) {
        const isOwned = (owned.data ?? []).some((o) => o.id === row.id);
        rows.set(row.id, {
          ...(row as Omit<OverviewCommunity, "relation" | "next" | "cover_src">),
          cover_src: (row.cover_url ? covers.get(row.cover_url) : null) ?? null,
          relation: isOwned ? "owner" : (relationById.get(row.id) ?? "member"),
          next: null,
        });
      }

      const ids = [...rows.keys()];
      if (ids.length) {
        const { data: events } = await supabase
          .from("events")
          .select("id, name, starts_at, ends_at, status, place, community_id")
          .in("community_id", ids)
          .eq("status", "active")
          .or(notEndedOrFilter())
          .order("starts_at", { ascending: true });
        for (const event of (events ?? []).filter((e) => isActiveEvent(e))) {
          const community = event.community_id ? rows.get(event.community_id) : null;
          if (community && !community.next) {
            community.next = {
              id: event.id,
              name: event.name,
              starts_at: event.starts_at,
              place: event.place ?? null,
            };
          }
        }
      }

      const all = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
      return {
        managing: all.filter((c) => c.relation === "owner" || c.relation === "host"),
        joined: all.filter((c) => c.relation === "member" || c.relation === "pending"),
      };
    },
  });
}

export type PublishableCommunity = {
  id: string;
  name: string;
  slug: string | null;
  /** A submission from this user arrives as pending instead of being published. */
  needsReview: boolean;
};

/**
 * Communities the signed-in user may put an event forward in — either published
 * straight away (owner / host) or submitted for review, when the community's
 * "Who can publish events?" policy allows it. `private.can_submit_community_event`
 * enforces exactly the same rule on the write.
 */
export function useManagedCommunities(userId: string | null | undefined) {
  return useQuery({
    queryKey: myManagedCommunitiesKey(userId),
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: async (): Promise<PublishableCommunity[]> => {
      const columns = "id, name, slug, event_publish_policy";
      const [owned, memberships] = await Promise.all([
        supabase.from("communities").select(columns).eq("owner_id", userId!),
        supabase
          .from("community_members")
          .select("community_id, role, status, can_publish_events")
          .eq("user_id", userId!)
          .eq("status", "member"),
      ]);

      const memberIds = (memberships.data ?? []).map((r) => r.community_id);
      const memberRows = memberIds.length
        ? ((await supabase.from("communities").select(columns).in("id", memberIds)).data ?? [])
        : [];

      const byId = new Map<string, PublishableCommunity>();
      for (const row of owned.data ?? []) {
        byId.set(row.id, { id: row.id, name: row.name, slug: row.slug, needsReview: false });
      }
      const membershipById = new Map(
        (memberships.data ?? []).map((m) => [m.community_id, m] as const),
      );
      for (const row of memberRows) {
        if (byId.has(row.id)) continue;
        const mine = membershipById.get(row.id);
        const manages = mine?.role === "host" || mine?.role === "admin" || mine?.role === "owner";
        const policy = (row as { event_publish_policy?: string }).event_publish_policy;
        const maySubmit =
          (policy === "approved_members" && Boolean(mine?.can_publish_events)) ||
          policy === "all_members_moderated";
        if (!manages && !maySubmit) continue;
        byId.set(row.id, {
          id: row.id,
          name: row.name,
          slug: row.slug,
          needsReview: !manages,
        });
      }
      return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}
