/**
 * Realtime foundation — state changes only, never GPS streaming.
 *
 * One shared channel per surface invalidates the relevant queries, so a Live
 * Intent appearing/ending or an event being created shows up without a manual
 * page refresh. Query `refetchInterval` stays in place as a self-healing
 * fallback when the socket is unavailable.
 */
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

/** Map + community surfaces: live intents and events. */
export function useRealtimeMap() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      void queryClient.invalidateQueries({ queryKey: ["community", "live"] });
      void queryClient.invalidateQueries({ queryKey: ["community", "events"] });
      void queryClient.invalidateQueries({ queryKey: ["live", "mine"] });
    };

    // A single named channel prevents duplicate subscriptions when several
    // surfaces mount this hook at once.
    const channel = supabase
      .channel("realtime-map")
      .on("postgres_changes", { event: "*", schema: "public", table: "live_statuses" }, invalidate)
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, invalidate)
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

/**
 * One community surface, live for every authorized viewer.
 *
 * The community page mixes two data sources: React Query hooks (members, my
 * membership/role, live members, community events) and the route loader's
 * server-rendered public card (member_count + upcoming schedule). Realtime
 * writes by *another* user only reached the query hooks, so the count and the
 * schedule stayed stale until a manual reload — hence `router.invalidate()`
 * here alongside targeted key invalidation.
 *
 * Scope is intentionally narrow: two `community_id`-filtered subscriptions on
 * one channel named after the community, so a rerender cannot stack duplicates
 * and no row outside this community is ever streamed. RLS still decides which
 * rows reach the socket, so pending/outsider viewers gain nothing.
 */
export function useRealtimeCommunity(communityId: string | null | undefined) {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    if (!communityId) return;

    const invalidate = () => {
      // Membership, role, members list and pending requests all live under the
      // ["community", id, ...] prefix — one targeted prefix, not the whole app.
      void queryClient.invalidateQueries({ queryKey: ["community", communityId] });
      void queryClient.invalidateQueries({ queryKey: ["community", "live", communityId] });
      void queryClient.invalidateQueries({ queryKey: ["community", "events", communityId] });
      // My own standing can flip (approved / removed), which changes what the
      // Overview and the global map may show me.
      void queryClient.invalidateQueries({ queryKey: ["communities"] });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      // Refreshes the loader-provided public card: member_count + upcoming.
      void router.invalidate();
    };

    const channel = supabase
      .channel(`community-${communityId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "community_members",
          filter: `community_id=eq.${communityId}`,
        },
        invalidate,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
          filter: `community_id=eq.${communityId}`,
        },
        invalidate,
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [communityId, queryClient, router]);
}
