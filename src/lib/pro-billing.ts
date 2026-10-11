import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useProBilling(userId?: string, isAdmin = false) {
  const client = useQueryClient();
  const offer = useQuery({
    queryKey: ["pro-billing", "offer"],
    enabled: Boolean(userId),
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("pro_offer").select("*").eq("id", true).single();
      if (error) throw error;
      return data;
    },
  });
  const access = useQuery({
    queryKey: ["pro-billing", "access", userId],
    enabled: Boolean(userId),
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pro_access")
        .select("valid_until")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const orders = useQuery({
    queryKey: ["pro-billing", "orders", userId, isAdmin],
    enabled: Boolean(userId),
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const query = supabase
        .from("pro_payment_orders")
        .select("*")
        .order("created_at", { ascending: false })
        .eq("user_id", userId!);
      const { data, error } = await query.limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const pending = useQuery({
    queryKey: ["pro-billing", "pending", userId],
    enabled: Boolean(userId && isAdmin),
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pro_payment_orders")
        .select("*")
        .eq("status", "reported")
        .order("reported_at", { ascending: true })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["pro-billing"] });
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_pro_order");
      if (error) throw error;
      return data;
    },
    onSuccess: refresh,
  });
  const report = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("report_pro_payment", { p_order_id: id });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const review = useMutation({
    mutationFn: async ({ id, confirm }: { id: string; confirm: boolean }) => {
      const { error } = await supabase.rpc("review_pro_payment", {
        p_order_id: id,
        p_confirm: confirm,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const sales = useMutation({
    mutationFn: async ({
      enabled,
      terms,
      contact,
    }: {
      enabled: boolean;
      terms: string;
      contact: string;
    }) => {
      const { error } = await supabase.rpc("set_pro_sales", {
        p_enabled: enabled,
        p_payment_terms: terms,
        p_support_contact: contact,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  return { offer, access, orders, pending, create, report, review, sales };
}
