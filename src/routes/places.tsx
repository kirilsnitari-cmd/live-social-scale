import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Briefcase, Clock3, Globe, Phone } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { GlassCard, Section } from "@/components/ui/section";
import { EmptyCityState } from "@/components/city/EmptyCityState";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";
import { useI18n, translate, getLocale } from "@/i18n";
import { categoryLabel } from "@/config/liveActivities";

export const Route = createFileRoute("/places")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "sys.places.metaTitle") },
      {
        name: "description",
        content: translate(getLocale(), "sys.places.metaDescription"),
      },
      { property: "og:title", content: translate(getLocale(), "sys.places.metaTitle") },
      {
        property: "og:description",
        content: translate(getLocale(), "sys.places.ogDescription"),
      },
    ],
  }),
  component: PlacesPage,
});

function PlacesPage() {
  const { t } = useI18n();
  // One global active city drives this list, exactly like the map.
  const { city } = useCity();
  const cityName = city?.name?.trim() || null;

  const places = useQuery({
    queryKey: ["places", "verified", cityName],
    queryFn: async () => {
      let query = supabase
        .from("places")
        .select("id, name, category, address, city, opening_hours, phone, website, photos")
        .eq("status", "approved")
        .limit(30);
      if (cityName) query = query.ilike("city", cityName);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell
      title={t("sys.places.title")}
      subtitle={
        cityName ? t("sys.places.subtitleCity", { city: cityName }) : t("sys.places.subtitle")
      }
    >
      <Section title={t("sys.places.verified")}>
        <div className="grid gap-3">
          {places.isLoading
            ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-3xl" />)
            : null}

          {(places.data ?? []).map((place) => (
            <GlassCard key={place.id} className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    {place.name}
                    <BadgeCheck
                      className="size-3.5 text-social"
                      aria-label={t("sys.places.verifiedBadge")}
                    />
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {categoryLabel(place.category) || t("sys.places.place")} ·{" "}
                    {place.address ?? place.city ?? t("sys.places.nearby")}
                  </p>
                </div>
                <StatusBadge tone="success">{t("sys.places.openToGuests")}</StatusBadge>
              </div>

              {place.photos?.length ? (
                <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
                  {place.photos.slice(0, 6).map((src) => (
                    <img
                      key={src}
                      src={src}
                      alt=""
                      loading="lazy"
                      className="h-20 w-28 shrink-0 rounded-2xl object-cover"
                    />
                  ))}
                </div>
              ) : null}

              {place.opening_hours || place.phone || place.website ? (
                <div className="flex flex-wrap gap-2 text-[0.7rem] text-muted-foreground">
                  {place.opening_hours ? (
                    <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                      <Clock3 className="size-3.5 text-social" aria-hidden />
                      <span className="max-w-[12rem] truncate">{place.opening_hours}</span>
                    </span>
                  ) : null}
                  {place.phone ? (
                    <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                      <Phone className="size-3.5 text-social" aria-hidden />
                      {place.phone}
                    </span>
                  ) : null}
                  {place.website ? (
                    <a
                      href={place.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors duration-200 hover:text-foreground"
                    >
                      <Globe className="size-3.5 text-social" aria-hidden />
                      <span className="max-w-[10rem] truncate">{place.website}</span>
                    </a>
                  ) : null}
                </div>
              ) : null}
            </GlassCard>
          ))}

          {!places.isLoading && (places.data?.length ?? 0) === 0 ? (
            <EmptyCityState cityName={cityName ?? undefined} compact />
          ) : null}
        </div>
      </Section>
    </AppShell>
  );
}
