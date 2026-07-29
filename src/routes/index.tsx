import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Layers, Navigation, Radio } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Live Social — карта живых намерений" },
      {
        name: "description",
        content:
          "Интерактивная карта Live Social: сообщества, места и активности, которые происходят рядом прямо сейчас.",
      },
      { property: "og:title", content: "Live Social — карта живых намерений" },
      {
        property: "og:description",
        content: "Открывайте сообщества, места и активности рядом на живой карте.",
      },
    ],
  }),
  component: MapHome,
});

function MapHome() {
  const nearby = useQuery({
    queryKey: ["map", "nearby"],
    queryFn: async () => {
      const [communities, places] = await Promise.all([
        supabase
          .from("communities")
          .select("id, name, category, city")
          .eq("visibility", "public")
          .limit(6),
        supabase
          .from("places")
          .select("id, name, category, city")
          .eq("is_verified", true)
          .limit(6),
      ]);
      return {
        communities: communities.data ?? [],
        places: places.data ?? [],
      };
    },
  });

  const pins = [
    { top: "24%", left: "22%", accent: "live" as const },
    { top: "38%", left: "62%", accent: "social" as const },
    { top: "58%", left: "34%", accent: "social" as const },
    { top: "68%", left: "72%", accent: "live" as const },
  ];

  const total = (nearby.data?.communities.length ?? 0) + (nearby.data?.places.length ?? 0);

  return (
    <AppShell
      title="Рядом сейчас"
      subtitle={total > 0 ? `${total} активных точек` : "Карта живых намерений"}
      action={
        <Button variant="glass" size="icon" aria-label="Моё местоположение">
          <Navigation className="size-4 text-social" />
        </Button>
      }
    >
      <div className="relative mt-1 h-[46dvh] overflow-hidden rounded-3xl border border-border">
        <div className="bg-surface absolute inset-0" />
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
          aria-hidden
        />
        {pins.map((pin, index) => (
          <span
            key={index}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ top: pin.top, left: pin.left }}
            aria-hidden
          >
            <span
              className={`pulse-ring absolute inset-0 rounded-full ${
                pin.accent === "live" ? "bg-live/50" : "bg-social/50"
              }`}
            />
            <span
              className={`relative block size-3.5 rounded-full ${
                pin.accent === "live" ? "bg-live glow-live" : "bg-social glow-social"
              }`}
            />
          </span>
        ))}
        <div className="glass absolute inset-x-3 bottom-3 flex items-center justify-between rounded-2xl px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Карта скоро оживёт</p>
            <p className="text-xs text-muted-foreground">
              Слой карты подключается на следующем этапе
            </p>
          </div>
          <Layers className="size-4 text-muted-foreground" aria-hidden />
        </div>
      </div>

      <Section title="Быстрое действие">
        <GlassCard className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">Поделиться намерением</p>
            <p className="text-xs text-muted-foreground">Что вы хотите сделать в ближайшие часы?</p>
          </div>
          <Button variant="live" size="sm" asChild>
            <Link to="/live">
              <Radio className="size-4" /> Live
            </Link>
          </Button>
        </GlassCard>
      </Section>

      <Section title="Сообщества рядом" hint={nearby.isLoading ? "Загрузка…" : undefined}>
        <div className="grid gap-3">
          {(nearby.data?.communities ?? []).map((community) => (
            <GlassCard key={community.id} className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">{community.name}</p>
                <p className="text-xs text-muted-foreground">
                  {community.category ?? "Сообщество"} · {community.city ?? "Рядом"}
                </p>
              </div>
              <span className="bg-social/15 text-social rounded-full px-2.5 py-1 text-[0.65rem]">
                открыто
              </span>
            </GlassCard>
          ))}
          {!nearby.isLoading && (nearby.data?.communities.length ?? 0) === 0 ? (
            <GlassCard className="text-sm text-muted-foreground">
              Пока рядом нет сообществ — станьте первым, кто его создаст.
            </GlassCard>
          ) : null}
        </div>
      </Section>
    </AppShell>
  );
}
