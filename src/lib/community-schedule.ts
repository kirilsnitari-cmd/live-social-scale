import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ScheduleEvent = {
  id: string;
  name: string;
  place: string;
  city: string | null;
  starts_at: string;
  ends_at: string | null;
  capacity: number | null;
  going: number | null;
  mine: boolean;
  amount_cents: number | null;
};
export function useCommunitySchedule(communityId: string, userId?: string) {
  return useQuery({
    queryKey: ["community", "schedule", communityId, userId ?? null],
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("community_schedule", {
        p_community_id: communityId,
      });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as unknown as ScheduleEvent[];
    },
  });
}
export { scheduleLink, announcementId, dayKey } from "./community-schedule-links";
