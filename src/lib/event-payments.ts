import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useEventPayment(eventId: string, userId?: string, isHost = false) {
  const queryClient = useQueryClient();
  const key = ["event-payment", eventId, userId ?? null];
  const terms = useQuery({
    queryKey: [...key, "terms"],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("event_payment_terms")
        .select("*")
        .eq("event_id", eventId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const reports = useQuery({
    queryKey: [...key, "reports"],
    enabled: Boolean(userId),
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("event_payment_reports")
        .select("*")
        .eq("event_id", eventId);
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["event-payment", eventId] });
  const roster = useQuery({
    queryKey: [...key, "roster"],
    enabled: Boolean(userId && isHost),
    retry: false,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("event_participants")
        .select("user_id")
        .eq("event_id", eventId)
        .eq("status", "going");
      if (error) throw error;
      const ids = [
        ...new Set([
          ...(rows ?? []).map((r) => r.user_id),
          ...(reports.data ?? []).map((r) => r.user_id),
        ]),
      ];
      if (!ids.length) return [];
      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", ids);
      if (profileError) throw profileError;
      return ids.map((id) => ({
        id,
        display_name: data?.find((p) => p.id === id)?.display_name ?? null,
      }));
    },
  });
  const report = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("report_event_payment", { p_event_id: eventId });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const review = useMutation({
    mutationFn: async ({ userId, confirm }: { userId: string; confirm: boolean }) => {
      const { error } = await supabase.rpc("review_event_payment", {
        p_event_id: eventId,
        p_user_id: userId,
        p_confirm: confirm,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const save = useMutation({
    mutationFn: async (input: {
      amount: number | null;
      method: string;
      url: string | null;
      recipient: string;
      instructions: string;
    }) => {
      // amount/url are nullable by design: null amount clears the terms,
      // null url is required for the on-site method.
      const { error } = await supabase.rpc("configure_event_payment", {
        p_event_id: eventId,
        p_amount_cents: input.amount as number,
        p_method: input.method,
        p_payment_url: input.url as string,
        p_recipient: input.recipient,
        p_instructions: input.instructions,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  return { terms, reports, roster, report, review, save };
}
