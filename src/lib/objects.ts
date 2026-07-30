/**
 * Core object lifecycle: businesses (places), events and communities.
 *
 * Every hook here is read/write symmetric: a list query plus the mutations that
 * change it, so any surface (map, list, profile) can stay in sync through the
 * shared query keys and the realtime bridge below.
 */
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type PlaceStatus = "pending" | "approved" | "rejected";

export type MyPlace = {
  id: string;
  name: string;
  category: string | null;
  address: string | null;
  city: string | null;
  description: string | null;
  status: PlaceStatus;
  cover_url: string | null;
  lat: number | null;
  lng: number | null;
};

export type EventRow = {
  id: string;
  host_id: string;
  name: string;
  place: string;
  description: string | null;
  starts_at: string;
  capacity: number | null;
  visibility: "public" | "invite";
  status: "active" | "cancelled";
  city: string | null;
  lat: number | null;
  lng: number | null;
  participants: number;
  joined: boolean;
  isHost: boolean;
};

export type CommunityRow = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  category: string | null;
  city: string | null;
  cover_url: string | null;
  member_count: number;
  visibility: "public" | "private";
  lat?: number | null;
  lng?: number | null;
  /** Current user's membership: null = not a member. */
  membership: "pending" | "member" | null;
  isOwner: boolean;
};

export type MemberRow = {
  user_id: string;
  role: string;
  status: "pending" | "member";
  display_name: string | null;
  avatar_url: string | null;
};

export type EventPatch = Partial<
  Pick<
    EventRow,
    "name" | "place" | "description" | "starts_at" | "capacity" | "visibility" | "lat" | "lng"
  >
>;

export type CommunityPatch = Partial<
  Pick<CommunityRow, "name" | "description" | "category" | "cover_url" | "visibility" | "lat" | "lng">
>;

const EVENT_COLUMNS =
  "id, host_id, name, place, description, starts_at, capacity, visibility, status, city, lat, lng";
const COMMUNITY_COLUMNS =
  "id, owner_id, name, description, category, city, cover_url, member_count, visibility";

/* ------------------------------------------------------------------ places */

export function useMyPlaces(userId?: string | null) {
  return useQuery({
    queryKey: ["places", "mine", userId ?? null],
    enabled: Boolean(userId),
    queryFn: async (): Promise<MyPlace[]> => {
      const { data, error } = await supabase
        .from("places")
        .select("id, name, category, address, city, description, status, cover_url, lat, lng")
        .eq("owner_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MyPlace[];
    },
  });
}

export function usePlaceMutations() {
  const queryClient = useQueryClient();
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["places"] });
    await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
  };

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<MyPlace> }) => {
      const { error } = await supabase.from("places").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("places").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { update, remove };
}

/* ------------------------------------------------------------------ events */

async function decorateEvents(
  rows: Record<string, unknown>[],
  userId?: string | null,
): Promise<EventRow[]> {
  const ids = rows.map((r) => r.id as string);
  if (!ids.length) return [];
  const { data: parts, error } = await supabase
    .from("event_participants")
    .select("event_id, user_id")
    .in("event_id", ids);
  if (error) throw error;

  const counts = new Map<string, number>();
  const mine = new Set<string>();
  for (const p of parts ?? []) {
    counts.set(p.event_id, (counts.get(p.event_id) ?? 0) + 1);
    if (userId && p.user_id === userId) mine.add(p.event_id);
  }

  return rows.map((row) => ({
    ...(row as unknown as Omit<EventRow, "participants" | "joined" | "isHost">),
    participants: counts.get(row.id as string) ?? 0,
    joined: mine.has(row.id as string),
    isHost: Boolean(userId) && row.host_id === userId,
  }));
}

/** Upcoming, non-cancelled events visible to the current viewer. */
export function useEvents(userId?: string | null) {
  return useQuery({
    queryKey: ["events", "upcoming", userId ?? null],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .eq("status", "active")
        .gte("starts_at", new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString())
        .order("starts_at", { ascending: true })
        .limit(50);
      if (error) throw error;
      return decorateEvents((data ?? []) as Record<string, unknown>[], userId);
    },
  });
}

/** Everything the current user hosts, including cancelled events. */
export function useMyEvents(userId?: string | null) {
  return useQuery({
    queryKey: ["events", "mine", userId ?? null],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .eq("host_id", userId!)
        .order("starts_at", { ascending: true });
      if (error) throw error;
      return decorateEvents((data ?? []) as Record<string, unknown>[], userId);
    },
  });
}

export function useEventParticipants(eventId?: string | null) {
  return useQuery({
    queryKey: ["events", "participants", eventId ?? null],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("event_participants")
        .select("user_id")
        .eq("event_id", eventId!);
      if (error) throw error;
      const ids = (data ?? []).map((r) => r.user_id);
      if (!ids.length) return [] as { id: string; display_name: string | null }[];
      const { data: people, error: peopleError } = await supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", ids);
      if (peopleError) throw peopleError;
      return people ?? [];
    },
  });
}

export function useEventMutations(userId?: string | null) {
  const queryClient = useQueryClient();
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["events"] });
    await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
  };

  const join = useMutation({
    mutationFn: async (eventId: string) => {
      const { error } = await supabase
        .from("event_participants")
        .insert({ event_id: eventId, user_id: userId! });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const leave = useMutation({
    mutationFn: async (eventId: string) => {
      const { error } = await supabase
        .from("event_participants")
        .delete()
        .eq("event_id", eventId)
        .eq("user_id", userId!);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: EventPatch }) => {
      const { error } = await supabase.from("events").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("events").update({ status: "cancelled" }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("events").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { join, leave, update, cancel, remove };
}

/* ------------------------------------------------------------- communities */

export function useCommunities(userId?: string | null) {
  return useQuery({
    queryKey: ["communities", "list", userId ?? null],
    queryFn: async (): Promise<CommunityRow[]> => {
      const { data, error } = await supabase
        .from("communities")
        .select(COMMUNITY_COLUMNS)
        .order("member_count", { ascending: false })
        .limit(50);
      if (error) throw error;

      let membership = new Map<string, "pending" | "member">();
      if (userId) {
        const { data: mine, error: mineError } = await supabase
          .from("community_members")
          .select("community_id, status")
          .eq("user_id", userId);
        if (mineError) throw mineError;
        membership = new Map(
          (mine ?? []).map((m) => [m.community_id, m.status as "pending" | "member"]),
        );
      }

      return (data ?? []).map((row) => ({
        ...(row as unknown as Omit<CommunityRow, "membership" | "isOwner">),
        membership: membership.get(row.id) ?? null,
        isOwner: Boolean(userId) && row.owner_id === userId,
      }));
    },
  });
}

/** Members and pending requests of one community (owner sees the requests). */
export function useCommunityMembers(communityId?: string | null) {
  return useQuery({
    queryKey: ["communities", "members", communityId ?? null],
    enabled: Boolean(communityId),
    queryFn: async (): Promise<MemberRow[]> => {
      const { data, error } = await supabase
        .from("community_members")
        .select("user_id, role, status")
        .eq("community_id", communityId!);
      if (error) throw error;
      const ids = (data ?? []).map((r) => r.user_id);
      if (!ids.length) return [];
      const { data: people, error: peopleError } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .in("id", ids);
      if (peopleError) throw peopleError;
      const byId = new Map((people ?? []).map((p) => [p.id, p]));
      return (data ?? []).map((m) => ({
        user_id: m.user_id,
        role: m.role,
        status: m.status as "pending" | "member",
        display_name: byId.get(m.user_id)?.display_name ?? null,
        avatar_url: byId.get(m.user_id)?.avatar_url ?? null,
      }));
    },
  });
}

export function useCommunityMutations() {
  const queryClient = useQueryClient();
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["communities"] });
    await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
  };

  const join = useMutation({
    mutationFn: async (communityId: string) => {
      const { data, error } = await supabase.rpc("join_community", { _community: communityId });
      if (error) throw error;
      return data as string;
    },
    onSuccess: refresh,
  });

  const leave = useMutation({
    mutationFn: async (communityId: string) => {
      const { error } = await supabase.rpc("leave_community", { _community: communityId });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const respond = useMutation({
    mutationFn: async (input: { communityId: string; userId: string; accept: boolean }) => {
      const { error } = await supabase.rpc("respond_community_request", {
        _community: input.communityId,
        _user: input.userId,
        _accept: input.accept,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const removeMember = useMutation({
    mutationFn: async (input: { communityId: string; userId: string }) => {
      const { error } = await supabase.rpc("remove_community_member", {
        _community: input.communityId,
        _user: input.userId,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: CommunityPatch }) => {
      const { error } = await supabase.from("communities").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("communities").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { join, leave, respond, removeMember, update, remove };
}

/* ---------------------------------------------------------------- realtime */

const REALTIME_TABLES: { table: string; keys: string[][] }[] = [
  { table: "places", keys: [["places"], ["map", "markers"]] },
  { table: "events", keys: [["events"], ["map", "markers"]] },
  { table: "event_participants", keys: [["events"]] },
  { table: "communities", keys: [["communities"], ["map", "markers"]] },
  { table: "community_members", keys: [["communities"]] },
  { table: "live_statuses", keys: [["map", "markers"]] },
];

/**
 * Single app-wide realtime bridge: any change to a core object invalidates the
 * queries that render it, so the map, lists and profile update without reload.
 */
export function useCoreRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase.channel("core-objects");
    for (const entry of REALTIME_TABLES) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: entry.table },
        () => {
          for (const key of entry.keys) void queryClient.invalidateQueries({ queryKey: key });
        },
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
