import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { tSys } from "@/i18n";
import { userMessage } from "@/lib/errors";

/**
 * Single source of truth for the caller's own live check-in.
 * A check-in is "active" while `is_active` is true and `expires_at` is ahead of
 * now — the exact same condition the map query and RLS use.
 */
export type ActiveLiveStatus = {
  id: string;
  intention: string;
  category: string | null;
  started_at: string;
  expires_at: string;
};

export const MY_LIVE_KEY = ["live", "mine"] as const;

export function useMyLiveStatus(userId: string | undefined) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: [...MY_LIVE_KEY, userId ?? null],
    enabled: Boolean(userId),
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async (): Promise<ActiveLiveStatus | null> => {
      const { data, error } = await supabase
        .from("live_statuses")
        .select("id, intention, category, started_at, expires_at")
        .eq("user_id", userId!)
        .eq("is_active", true)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as ActiveLiveStatus | null) ?? null;
    },
  });

  // Realtime: the map and this card react the moment a status starts or ends.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`live-status-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_statuses", filter: `user_id=eq.${userId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: MY_LIVE_KEY });
          void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  return query;
}

/** Ends the current check-in immediately: it leaves the map on the next tick. */
export function useStopLive(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("live_statuses")
        .update({ is_active: false, expires_at: new Date().toISOString() })
        .eq("user_id", userId!)
        .eq("is_active", true);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: MY_LIVE_KEY });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      toast.success(tSys("sys.liveStopped"));
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });
}

/**
 * Only one live check-in at a time — older ones are closed before a new one.
 * Errors are never swallowed: a failure here used to leave stale duplicates
 * on the map with no visible signal.
 */
export async function deactivateMyStatuses(userId: string) {
  const { error } = await supabase
    .from("live_statuses")
    .update({ is_active: false, expires_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("is_active", true);
  if (error) throw error;
}
