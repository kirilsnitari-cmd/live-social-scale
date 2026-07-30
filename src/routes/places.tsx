import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { DiscoverTabs } from "@/routes/events";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/places")({
  head: () => ({
    meta: [
      { title: "Места и бизнесы — Live Social" },
      {
        name: "description",
        content:
          "Подтверждённые места Live Social: кафе, студии и пространства, которые открыты для локальной аудитории.",
      },
      { property: "og:title", content: "Места и бизнесы — Live Social" },
      {
        property: "og:description",
        content: "Подтверждённые локальные места, открытые для живой аудитории рядом.",
      },
    ],
  }),
  component: PlacesPage,
});

function PlacesPage() {
  const places = useQuery({
    queryKey: ["places", "verified"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("places")
        .select("id, name, category, address, city")
        .eq("status", "approved")
        .limit(30);
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell title="Места" subtitle="Бизнесы и площадки рядом">
      <div className="mt-2">
        <DiscoverTabs active="places" />
      </div>

      <Section title="Подтверждённые места" hint={places.isLoading ? "Загрузка…" : undefined}>
        <div className="grid gap-3">
          {(places.data ?? []).map((place) => (
            <GlassCard key={place.id} className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  {place.name}
                  <BadgeCheck className="size-3.5 text-social" aria-label="Подтверждено" />
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {place.category ?? "Место"} · {place.address ?? place.city ?? "Рядом"}
                </p>
              </div>
            </GlassCard>
          ))}

          {!places.isLoading && (places.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="Мест пока нет"
              description="Бизнес-аккаунты смогут добавлять и подтверждать свои площадки в следующем модуле."
            />
          ) : null}
        </div>
      </Section>
    </AppShell>
  );
}
