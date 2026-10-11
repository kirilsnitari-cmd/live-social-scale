import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const eventCompaniesKey = (externalId: string, userId?: string | null) => [
  "events",
  "companies",
  externalId,
  userId ?? null,
];

/** Select through ordinary events RLS; never elevate access for a listing. */
export function useEventCompanies(externalId: string, userId?: string | null) {
  return useQuery({
    queryKey: eventCompaniesKey(externalId, userId),
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, name, place, starts_at, ends_at, capacity")
        .eq("external_event_id", externalId)
        .eq("visibility", "public")
        .eq("status", "active")
        .eq("review_status", "approved")
        .is("community_id", null)
        .gt("ends_at", new Date().toISOString())
        .order("starts_at", { ascending: true })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Optional enhancement: old deployments without the column keep working. */
export function useCompanySource(eventId: string, userId?: string | null) {
  return useQuery({
    queryKey: ["event", eventId, userId ?? null, "company-source"],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("external_event_id")
        .eq("id", eventId)
        .maybeSingle();
      if (error) throw error;
      return data?.external_event_id ?? null;
    },
  });
}
