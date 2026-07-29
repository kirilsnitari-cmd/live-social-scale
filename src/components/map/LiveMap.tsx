import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Layers, Locate, Search } from "lucide-react";

import { BrandMark } from "@/components/brand/BrandMark";
import { MarkerSheet, type MapMarker } from "@/components/map/MarkerSheet";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type LayerId = "all" | "people" | "places" | "communities" | "events";

const layers: { id: LayerId; label: string; accent: "live" | "social" }[] = [
  { id: "all", label: "Всё", accent: "social" },
  { id: "people", label: "Люди", accent: "live" },
  { id: "places", label: "Места", accent: "social" },
  { id: "communities", label: "Сообщества", accent: "social" },
  { id: "events", label: "События", accent: "live" },
];

/** Deterministic pseudo-position so every marker keeps a stable spot on the canvas. */
function positionFor(seed: string, index: number) {
  let hash = index * 97;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973;
  return {
    top: 14 + (hash % 68),
    left: 10 + ((hash * 7) % 76),
  };
}

const demoPeople: MapMarker[] = [
  {
    id: "demo-1",
    kind: "person",
    title: "Аня",
    subtitle: "Кофе · Ищу компанию",
    meta: "300 м · до 19:00",
    accent: "live",
    top: 28,
    left: 26,
  },
  {
    id: "demo-2",
    kind: "person",
    title: "Марк",
    subtitle: "Теннис · Ищу партнёра",
    meta: "1.2 км · до 20:00",
    accent: "live",
    top: 62,
    left: 20,
  },
  {
    id: "demo-3",
    kind: "person",
    title: "Лена",
    subtitle: "Бег · Планирую",
    meta: "800 м · в 19:30",
    accent: "live",
    top: 48,
    left: 72,
  },
  {
    id: "demo-4",
    kind: "event",
    title: "Джем на крыше",
    subtitle: "Музыка",
    meta: "Через 2 часа · 34 идут",
    accent: "live",
    top: 18,
    left: 58,
  },
  {
    id: "demo-5",
    kind: "place",
    title: "Bar Signal",
    subtitle: "Бар · Оживлённо",
    meta: "12 человек здесь",
    accent: "social",
    top: 76,
    left: 62,
  },
];

/**
 * The heart of the product: a full-bleed animated map canvas.
 * Real rows from the backend are merged with a lively demo layer so the
 * screen never feels empty, and every marker opens the quick-action sheet.
 */
export function LiveMap() {
  const [layer, setLayer] = useState<LayerId>("all");
  const [selected, setSelected] = useState<MapMarker | null>(null);

  const data = useQuery({
    queryKey: ["map", "markers"],
    queryFn: async () => {
      const [statuses, communities, places] = await Promise.all([
        supabase
          .from("live_statuses")
          .select("id, intention, category, expires_at")
          .gt("expires_at", new Date().toISOString())
          .limit(20),
        supabase
          .from("communities")
          .select("id, name, category, city, member_count")
          .eq("visibility", "public")
          .limit(12),
        supabase
          .from("places")
          .select("id, name, category, city")
          .eq("is_verified", true)
          .limit(12),
      ]);
      return {
        statuses: statuses.data ?? [],
        communities: communities.data ?? [],
        places: places.data ?? [],
      };
    },
  });

  const markers = useMemo<MapMarker[]>(() => {
    const live: MapMarker[] = (data.data?.statuses ?? []).map((row, index) => ({
      id: row.id,
      kind: "person",
      title: row.intention,
      subtitle: row.category ?? "Live-намерение",
      meta: `До ${new Date(row.expires_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`,
      accent: "live",
      ...positionFor(row.id, index),
    }));

    const comms: MapMarker[] = (data.data?.communities ?? []).map((row, index) => ({
      id: row.id,
      kind: "community",
      title: row.name,
      subtitle: row.category ?? "Сообщество",
      meta: `${row.member_count ?? 0} участников · ${row.city ?? "рядом"}`,
      accent: "social",
      ...positionFor(row.id, index + 40),
    }));

    const spots: MapMarker[] = (data.data?.places ?? []).map((row, index) => ({
      id: row.id,
      kind: "place",
      title: row.name,
      subtitle: row.category ?? "Место",
      meta: row.city ?? "Рядом",
      accent: "social",
      ...positionFor(row.id, index + 80),
    }));

    return [...demoPeople, ...live, ...comms, ...spots];
  }, [data.data]);

  const visible = useMemo(() => {
    if (layer === "all") return markers;
    const kind =
      layer === "people"
        ? "person"
        : layer === "places"
          ? "place"
          : layer === "communities"
            ? "community"
            : "event";
    return markers.filter((m) => m.kind === kind);
  }, [layer, markers]);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      {/* Map canvas */}
      <div className="bg-surface absolute inset-0" aria-hidden />
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
          backgroundSize: "46px 46px",
        }}
        aria-hidden
      />
      <div
        className="absolute inset-0 opacity-80"
        style={{ backgroundImage: "var(--gradient-aurora)" }}
        aria-hidden
      />
      <div
        className="border-social/20 absolute top-[-20%] left-[-35%] h-[130%] w-[80%] rotate-12 rounded-full border-2 opacity-40"
        aria-hidden
      />
      <div
        className="border-live/20 absolute right-[-30%] bottom-[-25%] h-[120%] w-[70%] -rotate-6 rounded-full border-2 opacity-40"
        aria-hidden
      />

      {/* You are here */}
      <span
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        aria-hidden
      >
        <span className="bg-social/40 pulse-ring absolute inset-0 rounded-full" />
        <BrandMark className="relative size-11" glow alt="" />
      </span>

      {/* Markers */}
      {visible.map((marker, index) => (
        <button
          key={marker.id}
          type="button"
          onClick={() => setSelected(marker)}
          aria-label={marker.title}
          className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-300 active:scale-90"
          style={{ top: `${marker.top}%`, left: `${marker.left}%` }}
        >
          <span
            className={cn(
              "pulse-ring absolute inset-0 rounded-full",
              marker.accent === "live" ? "bg-live/50" : "bg-social/50",
            )}
            style={{ animationDelay: `${(index % 6) * 0.4}s` }}
            aria-hidden
          />
          <span
            className={cn(
              "glass relative grid size-11 place-items-center rounded-full text-[0.65rem] font-semibold",
              marker.accent === "live" ? "text-live border-live/40" : "text-social border-social/40",
            )}
          >
            <span
              className={cn(
                "absolute -inset-px rounded-full opacity-25",
                marker.accent === "live" ? "bg-live" : "bg-social",
              )}
              aria-hidden
            />
            <span className="relative">{marker.title.slice(0, 2).toUpperCase()}</span>
          </span>
        </button>
      ))}

      {/* Top controls */}
      <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] space-y-2">
        <div className="glass flex items-center gap-3 rounded-3xl px-4 py-3">
          <BrandMark className="size-8" alt="" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">Рядом сейчас</p>
            <p className="text-xs text-muted-foreground">{visible.length} активных точек</p>
          </div>
          <span className="text-live flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-wide uppercase">
            <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
            live
          </span>
          <Search className="size-4 text-muted-foreground" aria-hidden />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
          {layers.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLayer(item.id)}
              className={cn(
                "glass shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300",
                layer === item.id
                  ? item.accent === "live"
                    ? "text-live border-live/40"
                    : "text-social border-social/40"
                  : "text-muted-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Side controls */}
      <div className="absolute right-3 bottom-40 flex flex-col gap-2">
        <button
          type="button"
          aria-label="Моё местоположение"
          className="glass grid size-11 place-items-center rounded-2xl"
        >
          <Locate className="size-4 text-social" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Слои карты"
          className="glass grid size-11 place-items-center rounded-2xl"
        >
          <Layers className="size-4 text-muted-foreground" aria-hidden />
        </button>
      </div>

      <MarkerSheet marker={selected} onOpenChange={(open) => !open && setSelected(null)} />
    </div>
  );
}
