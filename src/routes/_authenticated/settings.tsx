/**
 * The canonical home for every global utility: privacy, city, language,
 * installation, and sign-out. Profile stays about the person.
 */
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { EyeOff, LogOut, Pencil } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { CityPicker } from "@/components/city/CityPicker";
import { InstallSection } from "@/components/settings/InstallApp";
import { LanguageSwitcher } from "@/components/settings/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Настройки — Live Social" },
      {
        name: "description",
        content: "Приватность, язык, город, установка приложения и выход из аккаунта Live Social.",
      },
      { property: "og:title", content: "Настройки — Live Social" },
      {
        property: "og:description",
        content: "Управляйте приватностью, языком и городом в Live Social.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { t } = useI18n();
  const { user, profile, signOut } = useAuth();
  const { city } = useCity();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const privacy = useMutation({
    mutationFn: async (hidden: boolean) => {
      const { error } = await supabase
        .from("profiles")
        .update({ hide_from_map: hidden })
        .eq("id", user!.id);
      if (error) throw error;
      return hidden;
    },
    onMutate: async (hidden) => {
      await queryClient.cancelQueries({ queryKey: ["profile"] });
      const previous = queryClient.getQueryData(["profile", user?.id]);
      queryClient.setQueryData(["profile", user?.id], (old: unknown) =>
        old && typeof old === "object" ? { ...old, hide_from_map: hidden } : old,
      );
      return { previous };
    },
    onSuccess: async (hidden) => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      toast.success(hidden ? t("settings.hiddenOn") : t("settings.hiddenOff"));
    },
    onError: (error: Error, _hidden, context) => {
      if (context?.previous !== undefined)
        queryClient.setQueryData(["profile", user?.id], context.previous);
      toast.error(error.message);
    },
  });

  return (
    <AppShell title={t("settings.title")} subtitle={t("settings.subtitle")}>
      <Section title={t("settings.account")}>
        <GlassCard className="space-y-3">
          <p className="truncate text-sm font-medium">
            {profile?.display_name ?? user?.email ?? "—"}
          </p>
          <Button
            variant="glass"
            className="w-full"
            onClick={() => navigate({ to: "/onboarding" })}
          >
            <Pencil className="size-4" /> {t("settings.editProfile")}
          </Button>
        </GlassCard>
      </Section>

      <Section title={t("settings.privacy")}>
        <GlassCard className="space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">
              <EyeOff className="text-social size-4" aria-hidden /> {t("settings.hideFromMap")}
            </span>
            <Switch
              checked={Boolean(profile?.hide_from_map)}
              disabled={privacy.isPending}
              onCheckedChange={(next) => privacy.mutate(next)}
            />
          </label>
          <p className="text-xs text-muted-foreground">{t("settings.hideFromMapBody")}</p>
          {profile?.hide_from_map ? (
            <p className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-700">
              {t("settings.hiddenNote")}
            </p>
          ) : null}
        </GlassCard>
      </Section>

      <Section title={t("settings.location")}>
        <GlassCard className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm">
            <span className="block truncate font-medium">
              {city?.name || t("city.unknownCity")}
            </span>
            <span className="block text-xs text-muted-foreground">{t("city.chooseCityBody")}</span>
          </p>
          <Button variant="glass" size="sm" onClick={() => setCityPickerOpen(true)}>
            {t("city.changeCity")}
          </Button>
        </GlassCard>
      </Section>
      <CityPicker open={cityPickerOpen} onOpenChange={setCityPickerOpen} />

      <Section title={t("common.language")}>
        <GlassCard className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {t("common.english")} · {t("common.russian")}
          </p>
          <LanguageSwitcher />
        </GlassCard>
      </Section>

      <Section title={t("settings.app")}>
        <InstallSection />
      </Section>

      <Section title={t("settings.session")}>
        <Button
          variant="glass"
          className="w-full"
          onClick={async () => {
            await signOut();
            navigate({ to: "/auth", replace: true });
          }}
        >
          <LogOut className="size-4" /> {t("auth.signOut")}
        </Button>
      </Section>
    </AppShell>
  );
}
