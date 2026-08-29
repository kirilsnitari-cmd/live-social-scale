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
};

export const announcementsKey = (communityId: string | null | undefined) => [
  "community",
  communityId ?? null,
  "announcements",
];

export function useAnnouncements(communityId: string | null | undefined) {
  return useQuery({
    queryKey: announcementsKey(communityId),
    enabled: Boolean(communityId),
    queryFn: async (): Promise<Announcement[]> => {
      const { data, error } = await supabase
        .from("community_announcements")
        .select("id, title, body, audience, event_id, author_id, created_at")
        .eq("community_id", communityId!)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return (data ?? []) as Announcement[];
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
      });
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: announcementsKey(communityId) });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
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
