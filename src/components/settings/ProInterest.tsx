import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { GlassCard, Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";

export function ProInterest() {
  const { user } = useAuth();
  const { t } = useI18n();
  const request = useQuery({
    queryKey: ["pro-interest", user?.id],
    enabled: Boolean(user),
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pro_interest_requests")
        .select("user_id")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },
  });
  const join = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("pro_interest_requests").insert({ user_id: user!.id });
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: () => request.refetch(),
  });
  return (
    <Section title="LiveSocial Pro">
      <GlassCard className="space-y-3">
        <p className="font-medium">{t("proInterest.title")}</p>
        <p className="text-sm text-muted-foreground">{t("proInterest.body")}</p>
        <p className="text-xs text-muted-foreground">{t("proInterest.noCharge")}</p>
        {request.isError ? (
          <p role="alert" className="text-sm">
            {t("proInterest.unavailable")}
          </p>
        ) : request.data || join.isSuccess ? (
          <p role="status" className="text-sm">
            {t("proInterest.joined")}
          </p>
        ) : (
          <Button
            variant="glass"
            disabled={!user || request.isLoading || join.isPending}
            onClick={() => join.mutate()}
          >
            {t("proInterest.join")}
          </Button>
        )}
        {join.isError ? (
          <p role="alert" className="text-sm">
            {t("proInterest.failed")}
          </p>
        ) : null}
      </GlassCard>
    </Section>
  );
}
