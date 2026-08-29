/**
 * Participation state for events and communities.
 *
 * Both surfaces follow the same rule as the person cards: one primary CTA
 * whose label is derived from the real relationship row, never from local
 * component state. Mutations are optimistic so taps feel native, and every
 * failure rolls back and surfaces the backend message.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { isActiveEvent, notEndedOrFilter } from "@/lib/event-scope";
import { resolveAvatar, resolveAvatars } from "@/lib/avatar";
import { fetchEventCommunities, eventCoverSrc, type EventCommunity } from "@/lib/event-community";
import { myCommunityMembershipsKey, myEventsKey } from "@/lib/community-keys";
import { tSys } from "@/i18n";

export type EventAttendance = "going" | "interested" | null;
export type CommunityMembership = "member" | "pending" | null;

export type EventDetails = {
  id: string;
  name: string;
  description: string | null;
  place: string;
  city: string | null;
  starts_at: string;
  ends_at?: string | null;
  capacity: number | null;
  visibility: string;
  status: string;
  host_id: string;
  lat: number | null;
  lng: number | null;
  /** Stored cover path (private bucket) — use `cover_src` to render. */
  cover_url: string | null;
  /** Signed, renderable cover URL when the host uploaded one. */
  cover_src: string | null;

  /** Community that hosts this event, `null` for a city event. */
  community: EventCommunity | null;
  /** Community events: also shown on the city map / city discovery. */
  show_in_city: boolean;
  host: { id: string; display_name: string | null; avatar: string | null } | null;
  going: number;
  interested: number;
  attendees: { id: string; display_name: string | null; avatar: string | null }[];
  /** Attendance of the signed-in user, `null` when not participating. */
  mine: EventAttendance;
  isHost: boolean;
  isFull: boolean;
};

export const eventKey = (eventId: string | null | undefined, userId?: string | null) => [
  "event",
  eventId ?? null,
  userId ?? null,
];

/** Full event card payload: organiser, capacity, attendee avatars, own state. */
export function useEvent(eventId: string | null | undefined, userId: string | null | undefined) {
  return useQuery({
    queryKey: eventKey(eventId, userId),
    enabled: Boolean(eventId),
    queryFn: async (): Promise<EventDetails | null> => {
      const { data: event, error } = await supabase
        .from("events")
        .select(
          "id, name, description, place, city, starts_at, ends_at, capacity, visibility, status, host_id, lat, lng, cover_url, community_id, show_in_city",
        )

        .eq("id", eventId!)
        .maybeSingle();
      if (error) throw error;
      if (!event) return null;

      const { data: rows, error: partsError } = await supabase
        .from("event_participants")
        .select("user_id, status")
        .eq("event_id", event.id);
      if (partsError) throw partsError;

      const participants = rows ?? [];
      const going = participants.filter((r) => r.status === "going");
      const profileIds = [...new Set([event.host_id, ...going.slice(0, 24).map((r) => r.user_id)])];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .in("id", profileIds);

      const avatars = await resolveAvatars((profiles ?? []).map((p) => p.avatar_url));
      const decorate = (id: string) => {
        const p = (profiles ?? []).find((row) => row.id === id);
        if (!p) return null;
        return {
          id: p.id,
          display_name: p.display_name,
          avatar: (p.avatar_url ? avatars.get(p.avatar_url) : null) ?? null,
        };
      };

      const mineRow = userId ? participants.find((r) => r.user_id === userId) : undefined;

      const communities = await fetchEventCommunities([event.community_id]);
      const community = event.community_id ? (communities.get(event.community_id) ?? null) : null;

      return {
        ...event,
        community,
        // The community cover keeps a community event from looking unfinished.
        cover_src: eventCoverSrc(await resolveAvatar(event.cover_url), community),
        show_in_city: event.show_in_city ?? true,
        host: decorate(event.host_id),
        going: going.length,
        interested: participants.filter((r) => r.status === "interested").length,
        attendees: going
          .slice(0, 24)
          .map((r) => decorate(r.user_id))
          .filter(Boolean) as EventDetails["attendees"],
        mine: (mineRow?.status as EventAttendance) ?? null,
        isHost: Boolean(userId) && event.host_id === userId,
        isFull: event.capacity != null && going.length >= event.capacity,
      };
    },
  });
}

/** Sets, changes or clears attendance. `next === null` leaves the event. */
export function useSetAttendance(
  eventId: string | null | undefined,
  userId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const key = eventKey(eventId, userId);

  return useMutation({
    mutationFn: async (next: EventAttendance) => {
      if (!eventId || !userId) throw new Error(tSys("sys.errors.signInJoin"));
      if (next === null) {
        const { error } = await supabase
          .from("event_participants")
          .delete()
          .eq("event_id", eventId)
          .eq("user_id", userId);
        if (error) throw error;
        return null;
      }
      const { error } = await supabase
        .from("event_participants")
        .upsert(
          { event_id: eventId, user_id: userId, status: next },
          { onConflict: "event_id,user_id" },
        );
      if (error) throw error;
      return next;
    },
    // Optimistic: the CTA flips instantly, then reconciles with the server.
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<EventDetails | null>(key);
      if (previous) {
        const wasGoing = previous.mine === "going";
        const willGo = next === "going";
        queryClient.setQueryData<EventDetails>(key, {
          ...previous,
          mine: next,
          going: previous.going + (willGo ? 1 : 0) - (wasGoing ? 1 : 0),
        });
      }
      return { previous };
    },
    onError: (_error, _next, context) => {
      if (context?.previous !== undefined) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });
}

export type CommunityDetails = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  city: string | null;
  visibility: string;
  /** Who may find this community: visible_in_city | only_by_link. */
  discoverability: string;
  /** How somebody becomes a member: open | approval_required | invite_only. */
  join_policy: string;
  member_count: number;
  owner_id: string;
  owner: { id: string; display_name: string | null; avatar: string | null } | null;
  mine: CommunityMembership;
  /** My raw membership role inside this community (owner/host/admin/member). */
  myRole: string | null;
  isOwner: boolean;
  /** Pending join requests — only ever populated for the owner. */
  requests: { user_id: string; display_name: string | null; avatar: string | null }[];
};

export const communityKey = (id: string | null | undefined, userId?: string | null) => [
  "community",
  id ?? null,
  userId ?? null,
];

export function useCommunity(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  return useQuery({
    queryKey: communityKey(communityId, userId),
    enabled: Boolean(communityId),
    queryFn: async (): Promise<CommunityDetails | null> => {
      const { data: community, error } = await supabase
        .from("communities")
        .select(
          "id, name, description, category, city, visibility, discoverability, join_policy, member_count, owner_id",
        )
        .eq("id", communityId!)
        .maybeSingle();
      if (error) throw error;
      if (!community) return null;

      const { data: members } = await supabase
        .from("community_members")
        .select("user_id, status, role")
        .eq("community_id", community.id);

      const rows = members ?? [];
      const isOwner = Boolean(userId) && community.owner_id === userId;
      const pending = isOwner ? rows.filter((r) => r.status === "pending") : [];

      const profileIds = [...new Set([community.owner_id, ...pending.map((r) => r.user_id)])];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .in("id", profileIds);
      const avatars = await resolveAvatars((profiles ?? []).map((p) => p.avatar_url));
      const decorate = (id: string) => {
        const p = (profiles ?? []).find((row) => row.id === id);
        return p
          ? {
              id: p.id,
              display_name: p.display_name,
              avatar: (p.avatar_url ? avatars.get(p.avatar_url) : null) ?? null,
            }
          : null;
      };

      const mineRow = userId ? rows.find((r) => r.user_id === userId) : undefined;

      return {
        ...community,
        owner: decorate(community.owner_id),
        mine: (mineRow?.status as CommunityMembership) ?? null,
        myRole: mineRow?.role ?? null,
        isOwner,
        requests: pending.map((r) => ({
          user_id: r.user_id,
          display_name: decorate(r.user_id)?.display_name ?? null,
          avatar: decorate(r.user_id)?.avatar ?? null,
        })),
      };
    },
  });
}

/**
 * My own membership row, readable even when the community row itself is not.
 *
 * A discoverable-but-closed community (visible in city + approval/invite) is
 * hidden from outsiders by RLS, yet its discovery card still has to render one
 * honest relationship CTA. `community_members` rows scoped to `auth.uid()` are
 * always readable, so this is the safe half of the picture.
 */
export function useMyMembership(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  return useQuery({
    queryKey: ["community", communityId ?? null, "mine", userId ?? null],
    enabled: Boolean(communityId && userId),
    queryFn: async (): Promise<CommunityMembership> => {
      const { data, error } = await supabase
        .from("community_members")
        .select("status")
        .eq("community_id", communityId!)
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return (data?.status as CommunityMembership) ?? null;
    },
  });
}

/**
 * Join, or request to join — the database decides which from `join_policy`, and
 * refuses outright for an invite-only community.
 */
export function useJoinCommunity(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const key = communityKey(communityId, userId);

  return useMutation({
    mutationFn: async () => {
      if (!communityId) throw new Error(tSys("sys.errors.communityNotFound"));
      const { data, error } = await supabase.rpc("join_community", { _community: communityId });
      if (error) {
        // The backend is the only authority on the join policy; translate its
        // one product-level refusal instead of leaking a raw database error.
        if (error.message.includes("invite_required")) {
          throw new Error(tSys("access.inviteRequiredBody"));
        }
        throw error;
      }
      return data as CommunityMembership;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["community", communityId ?? null] });
      void queryClient.invalidateQueries({ queryKey: ["communities"] });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
    },
  });
}

export function useLeaveCommunity(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const key = communityKey(communityId, userId);

  return useMutation({
    mutationFn: async () => {
      if (!communityId) throw new Error(tSys("sys.errors.communityNotFound"));
      const { error } = await supabase.rpc("leave_community", { _community: communityId });
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["community", communityId ?? null] });
      void queryClient.invalidateQueries({ queryKey: ["communities"] });
    },
  });
}

/** Owner-side approval of a pending join request. */
export function useRespondCommunityRequest(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const key = communityKey(communityId, userId);

  return useMutation({
    mutationFn: async ({ member, accept }: { member: string; accept: boolean }) => {
      if (!communityId) throw new Error(tSys("sys.errors.communityNotFound"));
      const { error } = await supabase.rpc("respond_community_request", {
        _community: communityId,
        _user: member,
        _accept: accept,
      });
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: ["community", communityId ?? null] });
      void queryClient.invalidateQueries({ queryKey: ["communities"] });
    },
  });
}

export type MyCommunityMembership = {
  status: string;
  role: string;
  created_at: string;
  community: {
    id: string;
    name: string;
    category: string | null;
    member_count: number;
    visibility: string;
  } | null;
};

/**
 * Communities the signed-in user belongs to — used by the profile screen.
 *
 * Ordering is relationship recency (`community_members.created_at` desc) so a
 * community that was just created, joined, approved or accepted through a
 * secure invite is always first. Owned communities need no separate query:
 * the owner membership row is written by the `tg_community_owner_member`
 * trigger, so ownership participates in the same ordered list without
 * duplicating rows.
 *
 * Only live relationships are returned. Anything the current access model
 * treats as ended (declined/rejected/removed/left/banned/revoked) is dropped,
 * while `pending` stays so "Request sent" remains visible.
 */
export function useMyCommunities(userId: string | null | undefined) {
  return useQuery({
    queryKey: myCommunityMembershipsKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<MyCommunityMembership[]> => {
      const { data, error } = await supabase
        .from("community_members")
        .select(
          "status, role, created_at, community:communities(id, name, category, member_count, visibility)",
        )
        .eq("user_id", userId!)
        .in("status", ["member", "pending"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MyCommunityMembership[];
    },
  });
}

export type MyEventParticipation = {
  status: string;
  event: {
    id: string;
    name: string;
    place: string;
    city: string | null;
    starts_at: string;
    ends_at: string | null;
    status: string;
  } | null;
};

/**
 * Events the signed-in user is going to or interested in.
 *
 * Deterministic and honest about "upcoming": cancelled events and events that
 * already started in the past are filtered out at the database level, and the
 * remainder is ordered by start time so the soonest participation is first.
 */
export function useMyEvents(userId: string | null | undefined) {
  return useQuery({
    queryKey: myEventsKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<MyEventParticipation[]> => {
      const { data, error } = await supabase
        .from("event_participants")
        .select("status, event:events!inner(id, name, place, city, starts_at, ends_at, status)")
        .eq("user_id", userId!)
        .eq("event.status", "active")
        // Shared active-discovery semantics: a running event stays in the list
        // until its effective end (fallback duration when `ends_at` is null).
        .or(notEndedOrFilter(), { referencedTable: "events" })
        .order("starts_at", { ascending: true, referencedTable: "events" });
      if (error) throw error;
      return ((data ?? []) as MyEventParticipation[]).filter((row) =>
        row.event ? isActiveEvent(row.event) : false,
      );
    },
  });
}

/** The real stored role. `admin` is kept because existing rows may hold it. */
export type CommunityMemberRole = "owner" | "host" | "admin" | "member";

export type CommunityMember = {
  user_id: string;
  role: CommunityMemberRole;
  display_name: string | null;
  avatar: string | null;
};

export const communityMembersKey = (id: string | null | undefined) => [
  "community",
  id ?? null,
  "members",
];

const roleWeight: Record<CommunityMemberRole, number> = { owner: 0, host: 1, admin: 2, member: 3 };

/**
 * Approved members of a community: owner, then hosts/admins, then members.
 *
 * Only `status = 'member'` rows count, which is exactly what the
 * `member_count` trigger maintains — so the list length and every badge in the
 * app come from the same source of truth. RLS decides visibility: public
 * communities are readable by any signed-in user, private ones only by
 * approved members and the owner.
 */
export function useCommunityMembers(communityId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: communityMembersKey(communityId),
    enabled: Boolean(communityId) && enabled,
    queryFn: async (): Promise<CommunityMember[]> => {
      const { data: rows, error } = await supabase
        .from("community_members")
        .select("user_id, role, status")
        .eq("community_id", communityId!)
        .eq("status", "member");
      if (error) throw error;

      const members = rows ?? [];
      if (!members.length) return [];

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .in(
          "id",
          members.map((row) => row.user_id),
        );
      if (profilesError) throw profilesError;

      const avatars = await resolveAvatars((profiles ?? []).map((p) => p.avatar_url));

      return members
        .map((row) => {
          const profile = (profiles ?? []).find((p) => p.id === row.user_id);
          const role = (
            row.role === "owner" || row.role === "host" || row.role === "admin"
              ? row.role
              : "member"
          ) as CommunityMemberRole;
          return {
            user_id: row.user_id,
            role,
            display_name: profile?.display_name ?? null,
            avatar: (profile?.avatar_url ? avatars.get(profile.avatar_url) : null) ?? null,
          };
        })
        .sort(
          (a, b) =>
            roleWeight[a.role] - roleWeight[b.role] ||
            (a.display_name ?? "").localeCompare(b.display_name ?? ""),
        );
    },
  });
}

/**
 * Owner-only community deletion. Authorization is enforced by RLS
 * ("Owners can delete their communities"); the UI only hides the control.
 * Related rows follow the existing foreign keys: members, notification prefs,
 * announcements and notifications cascade, events and live statuses keep
 * existing but lose their community link.
 */
export function useDeleteCommunity(userId: string | null | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (communityId: string) => {
      const { error } = await supabase.from("communities").delete().eq("id", communityId);
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["communities"] });
      void queryClient.invalidateQueries({ queryKey: ["community"] });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      void queryClient.invalidateQueries({ queryKey: ["discovery"] });
      void queryClient.invalidateQueries({ queryKey: ["agenda", userId] });
    },
  });
}
