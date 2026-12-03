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
  const courtMarkersQuery = useCourtMarkers(city?.name);
  const courtMarkers = courtMarkersQuery.data ?? [];

  return (
    <div className="map-night relative h-[100dvh] w-full overflow-hidden bg-night-indigo">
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
      <MarkerSheet
        marker={selected}
        origin={center}
        onOpenChange={(open) => !open && setSelected(null)}
      />
    </div>
  );
}
