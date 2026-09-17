/**
 * Who may put an event on a community's schedule, and what happens to the
 * events that still need a decision.
 *
 * The database is the authority: `communities.event_publish_policy` plus
 * `private.can_submit_community_event` decide whether an insert is allowed, and
 * the insert trigger forces a member submission to `review_status = 'pending'`.
 * Everything here only mirrors that truth so the UI can show the right control.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";

export type EventPublishPolicy = "managers_only" | "approved_members" | "all_members_moderated";
export type EventReviewStatus = "draft" | "pending" | "approved" | "rejected";

export function publishPolicyOf(value: string | null | undefined): EventPublishPolicy {
  return value === "approved_members" || value === "all_members_moderated"
    ? value
    : "managers_only";
}

/** Manager = owner or host/admin member; the same set `can_manage_community` accepts. */
function isManagerRole(role: string | null | undefined) {
  return role === "owner" || role === "host" || role === "admin";
}

export type CommunityPublishRights = {
  policy: EventPublishPolicy;
  /** Owner / host: may publish directly and review submissions. */
  canManage: boolean;
  /** May put an event forward (directly or for review). */
  canSubmit: boolean;
  /** A submission from this person arrives as pending. */
  needsReview: boolean;
  /** This member is individually approved to submit under policy B. */
  approvedMember: boolean;
};

export const publishRightsKey = (communityId: string | null | undefined, userId?: string | null) => [
  "community",
  "publish-rights",
  communityId ?? null,
  userId ?? null,
];

/** My publishing standing inside one specific community. */
export function useCommunityPublishRights(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  return useQuery({
    queryKey: publishRightsKey(communityId, userId),
    enabled: Boolean(communityId),
    staleTime: 30_000,
    queryFn: async (): Promise<CommunityPublishRights> => {
      const [{ data: community }, { data: membership }] = await Promise.all([
        supabase
          .from("communities")
          .select("owner_id, event_publish_policy")
          .eq("id", communityId!)
          .maybeSingle(),
        userId
          ? supabase
              .from("community_members")
              .select("role, status, can_publish_events")
              .eq("community_id", communityId!)
              .eq("user_id", userId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const row = community as { owner_id?: string; event_publish_policy?: string } | null;
      const mine = membership as
        | { role?: string; status?: string; can_publish_events?: boolean }
        | null;
      const policy = publishPolicyOf(row?.event_publish_policy);
      const isMember = mine?.status === "member";
      const canManage = Boolean(
        (userId && row?.owner_id === userId) || (isMember && isManagerRole(mine?.role)),
      );
      const approvedMember = Boolean(isMember && mine?.can_publish_events);
      const memberMaySubmit =
        isMember &&
        ((policy === "approved_members" && approvedMember) || policy === "all_members_moderated");

      return {
        policy,
        canManage,
        canSubmit: canManage || memberMaySubmit,
        needsReview: !canManage && memberMaySubmit,
        approvedMember,
      };
    },
  });
}

export type ReviewableEvent = {
  id: string;
  name: string;
  place: string;
  city: string | null;
  starts_at: string;
  ends_at: string | null;
  review_status: EventReviewStatus;
  review_reason: string | null;
  reviewed_at: string | null;
  submitted_by: string | null;
  submitter_name: string | null;
  submitter_avatar: string | null;
  cover_src: string | null;
};

export const reviewQueueKey = (communityId: string | null | undefined) => [
  "community",
  "review-queue",
  communityId ?? null,
];

/**
 * Everything on this community's schedule that is not published yet, plus the
 * recently rejected rows. RLS already limits this to managers and the person who
 * submitted the event, so no extra role check is needed in the query.
 */
export function useCommunityReviewQueue(
  communityId: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: reviewQueueKey(communityId),
    enabled: Boolean(communityId) && enabled,
    staleTime: 15_000,
    queryFn: async (): Promise<ReviewableEvent[]> => {
      const { data, error } = await supabase
        .from("events")
        .select(
          "id, name, place, city, starts_at, ends_at, review_status, review_reason, reviewed_at, submitted_by, cover_url",
        )
        .eq("community_id", communityId!)
        .in("review_status", ["draft", "pending", "rejected"])
        .order("starts_at", { ascending: true })
        .limit(40);
      if (error) throw error;
      const rows = (data ?? []) as Record<string, unknown>[];
      if (!rows.length) return [];

      const submitterIds = [
        ...new Set(rows.map((row) => row.submitted_by as string | null).filter(Boolean)),
      ] as string[];
      const { data: profiles } = submitterIds.length
        ? await supabase
            .from("profiles")
            .select("id, display_name, avatar_url")
            .in("id", submitterIds)
        : { data: [] as { id: string; display_name: string | null; avatar_url: string | null }[] };

      const images = await resolveAvatars([
        ...rows.map((row) => row.cover_url as string | null),
        ...(profiles ?? []).map((p) => p.avatar_url),
      ]);
      const byId = new Map((profiles ?? []).map((p) => [p.id, p] as const));

      return rows.map((row) => {
        const submitter = row.submitted_by ? byId.get(row.submitted_by as string) : undefined;
        return {
          id: row.id as string,
          name: row.name as string,
          place: row.place as string,
          city: (row.city as string | null) ?? null,
          starts_at: row.starts_at as string,
          ends_at: (row.ends_at as string | null) ?? null,
          review_status: row.review_status as EventReviewStatus,
          review_reason: (row.review_reason as string | null) ?? null,
          reviewed_at: (row.reviewed_at as string | null) ?? null,
          submitted_by: (row.submitted_by as string | null) ?? null,
          submitter_name: submitter?.display_name ?? null,
          submitter_avatar:
            (submitter?.avatar_url ? images.get(submitter.avatar_url) : null) ?? null,
          cover_src: (row.cover_url ? images.get(row.cover_url as string) : null) ?? null,
        };
      });
    },
  });
}

/** Approve or reject a submission. The RPC re-checks that the caller manages the community. */
export function useReviewEvent(communityId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      eventId: string;
      decision: "approved" | "rejected";
      reason?: string;
    }) => {
      const { error } = await supabase.rpc("review_community_event" as never, {
        _event: input.eventId,
        _decision: input.decision,
        _reason: input.reason?.trim() || null,
      } as never);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: reviewQueueKey(communityId) });
      await queryClient.invalidateQueries({ queryKey: ["community"] });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });
}
