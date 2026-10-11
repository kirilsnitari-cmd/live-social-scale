/**
 * Community announcements — the cheapest possible host broadcast.
 *
 * A row in `community_announcements` is written by the owner/host; a database
 * trigger fans it out into `notifications` for the chosen audience, respecting
 * each member's community preferences. No new messaging system, no segmentation
 * beyond "all members" and "event attendees".
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { tSys } from "@/i18n";

export type Announcement = {
  id: string;
  title: string;
  body: string | null;
  audience: string;
  event_id: string | null;
  author_id: string;
  created_at: string;
  needs_help: boolean;
  helper_id: string | null;
  resolved_at: string | null;
  helper_name?: string | null;
};

export const announcementsKey = (communityId: string | null | undefined) => [
  "community",
  communityId ?? null,
  "announcements",
];

export function useAnnouncements(
  communityId: string | null | undefined,
  userId?: string,
  focusId?: string,
) {
  return useQuery({
    queryKey: [...announcementsKey(communityId), userId ?? null, focusId ?? null],
    enabled: Boolean(communityId && userId),
    retry: false,
    refetchInterval: 15000,
    queryFn: async (): Promise<Announcement[]> => {
      const { data, error } = await supabase
        .from("community_announcements")
        .select(
          "id, title, body, audience, event_id, author_id, created_at, needs_help, helper_id, resolved_at",
        )
        .eq("community_id", communityId!)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      const rows = (data ?? []) as Announcement[];
      if (focusId && !rows.some((r) => r.id === focusId)) {
        const { data: focused, error: focusError } = await supabase
          .from("community_announcements")
          .select(
            "id, title, body, audience, event_id, author_id, created_at, needs_help, helper_id, resolved_at",
          )
          .eq("community_id", communityId!)
          .eq("id", focusId)
          .maybeSingle();
        if (focusError) throw focusError;
        if (focused) rows.unshift(focused);
      }
      const ids = [
        ...new Set(rows.map((r) => r.helper_id).filter((id): id is string => Boolean(id))),
      ];
      const profiles = ids.length
        ? await supabase.from("profiles").select("id, display_name").in("id", ids)
        : { data: [] };
      return rows.map((r) => ({
        ...r,
        helper_name: profiles.data?.find((p) => p.id === r.helper_id)?.display_name ?? null,
      }));
    },
  });
}

export function usePublishAnnouncement(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      title: string;
      body?: string | null;
      audience?: "members" | "event_attendees";
      eventId?: string | null;
      needsHelp?: boolean;
    }) => {
      if (!communityId || !userId) throw new Error(tSys("sys.errors.signInAnnounce"));
      const title = input.title.trim();
      if (!title) throw new Error(tSys("sys.errors.announceTitle"));
      const { error } = await supabase.from("community_announcements").insert({
        community_id: communityId,
        author_id: userId,
        title,
        body: input.body?.trim() || null,
        audience: input.audience ?? "members",
        event_id: input.eventId ?? null,
        needs_help: input.needsHelp ?? false,
      });
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: announcementsKey(communityId) });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useCommunityRequest(communityId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      action: "help" | "withdraw" | "resolve" | "reopen";
    }) => {
      const { error } =
        input.action === "help" || input.action === "withdraw"
          ? await supabase.rpc("claim_community_help", {
              p_announcement_id: input.id,
              p_help: input.action === "help",
            })
          : await supabase.rpc("resolve_community_request", {
              p_announcement_id: input.id,
              p_resolved: input.action === "resolve",
            });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: announcementsKey(communityId) }),
  });
}

export function useDeleteAnnouncement(communityId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("community_announcements").delete().eq("id", id);
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: announcementsKey(communityId) });
    },
  });
}
