/**
 * The canonical home for every global utility: privacy, city, language,
 * installation, and sign-out. Profile stays about the person.
 */
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, Pencil } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { CityPicker } from "@/components/city/CityPicker";
import { InstallSection } from "@/components/settings/InstallApp";
import { LanguageSwitcher } from "@/components/settings/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { RowGroup, Section, UtilityRow } from "@/components/ui/section";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, translate, getLocale } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "settings.k1") },
      {
        name: "description",
        content: translate(getLocale(), "settings.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "settings.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "settings.k3"),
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
        <RowGroup>
          <UtilityRow
            title={profile?.display_name ?? user?.email ?? "—"}
            description={t("settings.editProfile")}
            action={
              <Button variant="glass" size="sm" onClick={() => navigate({ to: "/onboarding" })}>
                <Pencil className="size-4" /> {t("settings.editProfile")}
              </Button>
            }
          />
          <UtilityRow
            title={city?.name || t("city.unknownCity")}
            description={t("city.chooseCityBody")}
            action={
              <Button variant="glass" size="sm" onClick={() => setCityPickerOpen(true)}>
                {t("city.changeCity")}
              </Button>
            }
          />
          <UtilityRow
            title={t("common.language")}
            description={`${t("common.english")} · ${t("common.russian")}`}
            action={<LanguageSwitcher />}
          />
        </RowGroup>
      </Section>
      <CityPicker open={cityPickerOpen} onOpenChange={setCityPickerOpen} />

      <Section title={t("settings.privacy")}>
        <RowGroup>
          <UtilityRow
            title={t("settings.hideFromMap")}
            description={t("settings.hideFromMapBody")}
            action={
              <Switch
                checked={Boolean(profile?.hide_from_map)}
                disabled={privacy.isPending}
                onCheckedChange={(next) => privacy.mutate(next)}
                aria-label={t("settings.hideFromMap")}
              />
            }
          >
            {profile?.hide_from_map ? (
              <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                {t("settings.hiddenNote")}
              </p>
            ) : null}
          </UtilityRow>
        </RowGroup>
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
