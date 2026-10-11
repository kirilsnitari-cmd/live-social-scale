/**
 * The canonical home for every global utility: privacy, city, language,
 * installation, and sign-out. Profile stays about the person.
 */
import { useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, Pencil, Share2 } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { AppShell } from "@/components/layout/AppShell";
import { CityPicker } from "@/components/city/CityPicker";
import { InstallSection } from "@/components/settings/InstallApp";
import { InstallDiagnostics } from "@/components/settings/InstallDiagnostics";
import { PhonePushSection } from "@/components/settings/PhonePush";
import { EventSyncSection } from "@/components/settings/EventSyncPanel";
import { LanguageSwitcher } from "@/components/settings/LanguageSwitcher";
import { ProInterest } from "@/components/settings/ProInterest";
import { Button } from "@/components/ui/button";
import { RowGroup, Section, UtilityRow } from "@/components/ui/section";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, translate, getLocale } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";
import { useReferralCode } from "@/lib/referral";
import { shareApp } from "@/lib/share";
import { legalDocument, legalMeta } from "@/lib/legal-content";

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
  const { t, locale } = useI18n();
  const { user, profile, signOut } = useAuth();
  const { city } = useCity();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Personal, stable invite code. Read through a security-definer RPC that
  // only ever returns the caller's own code — profiles.referral_code is not
  // part of the authenticated column whitelist and never will be.
  const referral = useReferralCode(user?.id);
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
      toast.error(userMessage(error));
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
      <ProInterest />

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
        <RowGroup>
          <UtilityRow
            title={t("shareApp.row")}
            description={t("shareApp.body")}
            action={
              referral.isError ? (
                <Button
                  variant="glass"
                  size="sm"
                  disabled={referral.isFetching}
                  onClick={() => {
                    toast.error(t("shareApp.codeFailed"));
                    void referral.refetch();
                  }}
                >
                  <Share2 className="size-4 shrink-0" />
                  <span className="truncate">{t("shareApp.retry")}</span>
                </Button>
              ) : (
                <Button
                  variant="glass"
                  size="sm"
                  disabled={sharing || referral.isPending || !referral.data}
                  onClick={async () => {
                    setSharing(true);
                    try {
                      await shareApp(referral.data, t);
                    } finally {
                      setSharing(false);
                    }
                  }}
                >
                  <Share2 className="size-4 shrink-0" />
                  <span className="truncate">{t("shareApp.action")}</span>
                </Button>
              )
            }
          />
        </RowGroup>
        <InstallSection />
        <InstallDiagnostics />
        <PhonePushSection />
      </Section>

      <EventSyncSection />

      <Section title={locale === "ru" ? "Правовая информация" : "Legal"}>
        <RowGroup>
          {(["privacy", "terms", "guidelines"] as const).map((doc) => (
            <UtilityRow
              key={doc}
              title={legalDocument(doc, locale).title}
              action={
                <Button variant="glass" size="sm" asChild>
                  <Link to={legalMeta[doc].path as "/privacy"}>
                    {locale === "ru" ? "Открыть" : "Open"}
                  </Link>
                </Button>
              }
            />
          ))}
        </RowGroup>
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
