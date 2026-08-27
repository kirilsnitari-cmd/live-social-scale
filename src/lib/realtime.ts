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
