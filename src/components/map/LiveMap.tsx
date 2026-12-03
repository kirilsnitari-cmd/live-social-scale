import { lazy, Suspense, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { ChevronDown, Search } from "lucide-react";

import { NotificationBell } from "@/components/layout/NotificationBell";
import { MarkerSheet } from "@/components/map/MarkerSheet";
import { GlobalSearchSheet } from "@/components/map/GlobalSearchSheet";
import { CityPicker } from "@/components/city/CityPicker";
import { useCity } from "@/lib/city";
import { cn } from "@/lib/utils";
import type { MapMarker } from "@/lib/geo";
import { useCourtMarkers } from "@/lib/court-markers";

const MapCanvas = lazy(() => import("@/components/map/MapCanvas"));

export function LiveMap({
  focusId,
  communityId = null,
  communityName = null,
  initialLayer = "all",
}: {
  focusId?: string | null;
  initialLayer?: string;
  communityId?: string | null;
  communityName?: string | null;
}) {
  const { city, center, zoom } = useCity();
  const [selected, setSelected] = useState<MapMarker | null>(null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [layer, setLayer] = useState(initialLayer ?? "all");

  const courtMarkersQuery = useCourtMarkers(city?.name);
  const courtMarkers = courtMarkersQuery.data ?? [];

  const layers = [
    { id: "all", label: "Все" },
    { id: "events", label: "События" },
    { id: "courts", label: "Корты" },
    { id: "communities", label: "Сообщества" },
    { id: "places", label: "Места" },
  ] as const;

  return (
    <div className="map-night relative h-[100dvh] w-full overflow-hidden bg-night-indigo">
      {/* ===== ВЕРХНЯЯ ПАНЕЛЬ ===== */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="pointer-events-auto space-y-2">
          {/* Строка: Город + Поиск + Уведомления */}
          <div className="surface-float flex items-center gap-2 rounded-2xl px-3 py-2.5">
            <button
              type="button"
              onClick={() => setCityPickerOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              <span className="truncate text-sm font-semibold">
                {city?.name ?? "Выбрать город"}
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Поиск"
              className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
            >
              <Search className="size-4" />
            </button>

            <NotificationBell indicator="dot" />
          </div>

          {/* Чипы категорий */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {layers.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLayer(item.id)}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                  layer === item.id
                    ? "chip-selected bg-foreground text-background"
                    : "bg-muted/60 text-muted-foreground"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Карта */}
      <ClientOnly fallback={null}>
        <Suspense fallback={null}>
          <MapCanvas
            markers={courtMarkers}
            focusId={focusId ?? null}
            selectedId={selected?.id ?? null}
            onSelect={setSelected}
            initialCenter={center}
            initialZoom={zoom ?? 12}
          />
        </Suspense>
      </ClientOnly>

      {/* Шит маркера */}
      <MarkerSheet
        marker={selected}
        origin={center}
        onOpenChange={(open) => !open && setSelected(null)}
      />

      {/* Диалоги */}
      <CityPicker open={cityPickerOpen} onOpenChange={setCityPickerOpen} />

      <GlobalSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        cityName={city?.name}
        center={center}
        layer={layer}
        onShowOnMap={() => setSearchOpen(false)}
      />
    </div>
  );
}