/**
 * One notification model for the whole app.
 *
 * The database `notifications` table is the single source of truth: every
 * meaningful state change (meeting proposed, event moved, event cancelled,
 * join request approved, announcement, reminder) is written there by database
 * triggers. Push is only a delivery channel layered on top — the Notification
 * Center works fully without it, and nothing in the product depends on the
 * browser having granted permission.
 */
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { hiddenReminderIds } from "@/lib/notification-triage";
import { useNotificationEntities } from "@/lib/notification-display";
import { lazyLabels, tSys } from "@/i18n";

export type NotificationKind = Database["public"]["Enums"]["notification_kind"];
export type NotificationPriority = Database["public"]["Enums"]["notification_priority"];

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  priority: NotificationPriority;
  title: string;
  body: string | null;
  event_id: string | null;
  community_id: string | null;
  connection_id: string | null;
  actor_id: string | null;
  dedupe_key: string | null;
  read_at: string | null;
  created_at: string;
};

/** Actionable items must never be buried under passive discovery. */
export const priorityWeight: Record<NotificationPriority, number> = {
  critical: 0,
  reminder: 1,
  discovery: 2,
};

export const priorityLabel = lazyLabels<NotificationPriority>({
  critical: "status.priority.critical",
  reminder: "status.priority.reminder",
  discovery: "status.priority.discovery",
});

export const notificationsKey = (userId: string | null | undefined) => [
  "notifications",
  userId ?? null,
];

export function useNotifications(userId: string | null | undefined) {
  return useQuery({
    queryKey: notificationsKey(userId),
    enabled: Boolean(userId),
    staleTime: 20_000,
    queryFn: async (): Promise<AppNotification[]> => {
      const { data, error } = await supabase
        .from("notifications")
        .select(
          "id, kind, priority, title, body, event_id, community_id, connection_id, actor_id, dedupe_key, read_at, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(80);
      if (error) throw error;
      return (data ?? []) as AppNotification[];
    },
  });
}

/**
 * Unread badge for the tab bar / header bell.
 *
 * Counts only notifications the user can actually still see in the Notification
 * Center: reminder lifecycle rows that are superseded OR whose event has ended
 * are hidden from presentation, so they must not inflate the badge either. One
 * lifecycle = at most one unread, and only while the event is still ahead.
 */
export function useUnreadCount(userId: string | null | undefined) {
  const notifications = useNotifications(userId);
  const items = notifications.data ?? [];
  const entities = useNotificationEntities(items);
  const hidden = hiddenReminderIds(items, entities.data);
  return items.filter((n) => !n.read_at && !hidden.has(n.id)).length;
}

export function useMarkNotificationsRead(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[] | "all") => {
      if (!userId) return;
      let query = supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null);
      if (ids !== "all") {
        if (!ids.length) return;
        query = query.in("id", ids);
      }
      const { error } = await query;
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/**
 * Resolving an action must also settle its durable notification.
 *
 * The Notification Center stays the history/source of truth, so nothing is
 * deleted: the actionable row is only marked read once the user answered the
 * Hi or the meeting through any surface (peek, Meetings, meeting page). Scoping
 * is the safest existing identifier — `connection_id` for meetings, the
 * `connection-hi:<request id>` dedupe key for a Hi — so unrelated
 * notifications are never touched.
 */
const MEETING_ACTION_KINDS: NotificationKind[] = [
  "meeting_proposed",
  "meeting_change_proposed",
  "meeting_accepted",
  "meeting_declined",
];

export async function markMeetingActionRead(connectionId: string) {
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("connection_id", connectionId)
    .in("kind", MEETING_ACTION_KINDS)
    .is("read_at", null);
}

export async function markHiActionRead(requestId: string) {
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("dedupe_key", `connection-hi:${requestId}`)
    .is("read_at", null);
}

export function useDeleteNotification(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!userId) return;
      const { error } = await supabase.from("notifications").delete().eq("id", id);
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/**
 * One subscription for the whole session, mounted once by the root shell.
 * A new notification also invalidates the surfaces it can change (agenda,
 * meetings, events) so the UI reacts without a second channel.
 */
export function useRealtimeNotifications(userId: string | null | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["notifications"] });
          void queryClient.invalidateQueries({ queryKey: ["events"] });
          void queryClient.invalidateQueries({ queryKey: ["inbox"] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, userId]);
}

/** Per-community notification preferences — read + upsert in one hook pair. */
export type CommunityPrefs = {
  important: boolean;
  event_reminders: boolean;
  new_events: boolean;
  announcements: boolean;
  member_live: boolean;
};

export const defaultCommunityPrefs: CommunityPrefs = {
  important: true,
  event_reminders: true,
  new_events: true,
  announcements: true,
  // Never spam every member because one member went live.
  member_live: false,
};

export const communityPrefsKey = (
  communityId: string | null | undefined,
  userId?: string | null,
) => ["community", communityId ?? null, "notification-prefs", userId ?? null];

export function useCommunityPrefs(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  return useQuery({
    queryKey: communityPrefsKey(communityId, userId),
    enabled: Boolean(communityId && userId),
    queryFn: async (): Promise<CommunityPrefs> => {
      const { data, error } = await supabase
        .from("community_notification_prefs")
        .select("important, event_reminders, new_events, announcements, member_live")
        .eq("community_id", communityId!)
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data ? (data as CommunityPrefs) : defaultCommunityPrefs;
    },
  });
}

export function useSetCommunityPrefs(
  communityId: string | null | undefined,
  userId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const key = communityPrefsKey(communityId, userId);

  return useMutation({
    mutationFn: async (next: Partial<CommunityPrefs>) => {
      if (!communityId || !userId) throw new Error(tSys("sys.errors.signInNotifications"));
      const current = queryClient.getQueryData<CommunityPrefs>(key) ?? defaultCommunityPrefs;
      const { error } = await supabase
        .from("community_notification_prefs")
        .upsert(
          { community_id: communityId, user_id: userId, ...current, ...next },
          { onConflict: "community_id,user_id" },
        );
      if (error) throw error;
      return { ...current, ...next };
    },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CommunityPrefs>(key);
      queryClient.setQueryData<CommunityPrefs>(key, {
        ...(previous ?? defaultCommunityPrefs),
        ...next,
      });
      return { previous };
    },
    onError: (_error, _next, context) => {
      if (context?.previous !== undefined) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}
