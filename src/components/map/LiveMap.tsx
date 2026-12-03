import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Locate, Loader2, Minus, Plus, Radio, Search } from "lucide-react";

import { BrandMark } from "@/components/brand/BrandMark";
import { NotificationBell } from "@/components/layout/NotificationBell";

import { MmdmVenueSheet, useMmdmProgramme, venueMarker } from "@/components/map/MmdmVenuePreview";
import { VdnhListingSheet, vdnhMarkers } from "@/components/map/VdnhListings";
import { MarkerSheet } from "@/components/map/MarkerSheet";
import { GlobalSearchSheet } from "@/components/map/GlobalSearchSheet";
import type { SearchHit } from "@/lib/global-search";
import { CommunityBrowseSheet } from "@/components/map/CommunityBrowseSheet";
import {
  useCityCommunityBrowse,
  useMyCommunityBrowse,
  type BrowseCommunity,
} from "@/lib/community-browse";
import type { MapApi } from "@/components/map/MapCanvas";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";
import { SIMULATOR_AVAILABLE, useDemoSession } from "@/lib/demo";
import { CityPicker } from "@/components/city/CityPicker";
import { EmptyCityState } from "@/components/city/EmptyCityState";
import { useI18n } from "@/i18n";
import { useCity } from "@/lib/city";
import { cityScope } from "@/lib/city-scope";
import { useCityExternalEvents } from "@/lib/external-events";
import { eventEndsAtMs, eventPhase, useNowTick } from "@/lib/agenda";
import { cityBoundingBox, isWithinCityView, makeDemoMarkers, type MapMarker } from "@/lib/geo";
import {
  CITY_DISCOVERY_OR,
  isActiveEvent,
  isCityDiscoverable,
  notEndedOrFilter,
} from "@/lib/event-scope";
import { requestPosition } from "@/lib/location-consent";
import { policy } from "@/lib/policy";
import { useRealtimeMap } from "@/lib/realtime";

import { cn } from "@/lib/utils";
import { categoryLabel } from "@/config/liveActivities";
import { useCourtMarkers } from "@/lib/court-markers";
import { useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { CityPicker } from "@/components/city/CityPicker";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { GlobalSearchSheet } from "@/components/map/GlobalSearchSheet";
import { cn } from "@/lib/utils";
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