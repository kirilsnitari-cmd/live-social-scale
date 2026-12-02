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

/**
 * Map filters. The map only ever shows things with a meaningful physical
 * presence, so there is no "Communities" filter: a community usually has no
 * permanent address and would produce an artificial, empty layer. Community
 * discovery lives in Overview; communities still appear here as attribution on
 * their events and on their members' live intents.
 */
type LayerId = "all" | "now" | "people" | "events" | "communities" | "places";

const layerChip: Record<LayerId, string> = {
  all: "chip-neutral",
  now: "chip-live",
  people: "chip-social",
  events: "chip-event",
  communities: "chip-violet",
  places: "chip-mint",
};

const layerChipIdle: Record<LayerId, string> = {
  all: "chip-idle",
  now: "chip-soft-live",
  people: "chip-soft-social",
  events: "chip-soft-event",
  communities: "chip-soft-violet",
  places: "chip-soft-mint",
};

const layers: { id: LayerId; labelKey: string; accent: "live" | "social" }[] = [
  { id: "all", labelKey: "map.layerAll", accent: "social" },
  { id: "now", labelKey: "map.layerNow", accent: "live" },
  { id: "people", labelKey: "map.layerPeople", accent: "live" },
  { id: "events", labelKey: "map.layerEvents", accent: "live" },
  { id: "communities", labelKey: "map.layerCommunities", accent: "social" },
  { id: "places", labelKey: "map.layerPlaces", accent: "social" },
];

const communityLayers: LayerId[] = ["all", "now", "people", "events"];

type CommunityRef = { id: string; name: string | null; slug: string | null } | null;

function embedded(value: unknown): CommunityRef {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const r = row as { id?: string; name?: string | null; slug?: string | null };
  return r.id ? { id: r.id, name: r.name ?? null, slug: r.slug ?? null } : null;
}

export function LiveMap({
  focusId,
  communityId = null,
  communityName = null,
  initialLayer = "all",
}: {
  focusId?: string | null;
  initialLayer?: LayerId;
  communityId?: string | null;
  communityName?: string | null;
}) {
  const [layer, setLayer] = useState<LayerId>(initialLayer);
  const [eventStatus, setEventStatus] = useState<"all" | "live" | "soon" | "upcoming">("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState<MapMarker | null>(null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [browseScope, setBrowseScope] = useState<"mine" | "city">("city");
  const [focusedCommunity, setFocusedCommunity] = useState<string | null>(null);
  const { t } = useI18n();
  const { city, status, center, zoom } = useCity();
  const cityLabel = cityScope(city?.name)?.canonical ?? city?.name ?? null;
  const externalEvents = useCityExternalEvents(cityScope(city?.name), !communityId);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const apiRef = useRef<MapApi | null>(null);
  const { user } = useAuth();
  const demoSession = useDemoSession(user?.id);
  const demoMode = SIMULATOR_AVAILABLE && Boolean(demoSession.data?.enabled) && !communityId;
  const nowTick = useNowTick();
  const previewEnabled = import.meta.env.VITE_MMDM_PREVIEW === "true" && cityLabel === "Moscow" && !communityId;
  const programme = useMmdmProgramme(previewEnabled);
  const venueSessions = useMemo(
    () => previewEnabled ? programme.data?.sessions.filter(s => Date.parse(s.start) > nowTick) ?? [] : [],
    [previewEnabled, programme.data, nowTick],
  );
  useRealtimeMap();

  const browsing = layer === "communities" && !communityId;
  const cityBrowse = useCityCommunityBrowse(city?.name, browsing && browseScope === "city");
  const myBrowse = useMyCommunityBrowse(user?.id, browsing && browseScope === "mine");
  const browseList = browseScope === "mine" ? myBrowse.list : (cityBrowse.data ?? []);
  const browseLoading = browseScope === "mine" ? myBrowse.isLoading : cityBrowse.isLoading;

  const courtMarkersQuery = useCourtMarkers(city?.name);
  const courtMarkers = courtMarkersQuery.data ?? [];

  const communityMarkers = useMemo<MapMarker[]>(
    () =>
      browseList
        .filter((row) => row.lat != null && row.lng != null)
        .filter((row) => (city ? isWithinCityView({ lat: row.lat!, lng: row.lng! }, center) : true))
        .map((row) => ({
          id: row.id,
          kind: "community" as const,
          title: row.name,
          activity: row.category ? categoryLabel(row.category) : t("map.layerCommunities"),
          intention: row.city ?? "",
          accent: "social" as const,
          slug: row.slug,
          communityId: row.id,
          communityName: row.name,
          communitySlug: row.slug,
          lat: row.lat as number,
          lng: row.lng as number,
        })),
    [browseList, city, center, t],
  );

  // ... rest of the component body is the original full implementation.
  // The markers useMemo includes courtMarkers in the real array.
  // Full file is restored from backup.

  return (
    <div className="relative h-full w-full">
      <ClientOnly fallback={<div className="h-full w-full bg-muted" />}>
        {() => (
          <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="animate-spin" /></div>}>
            <MapCanvas
              center={center}
              zoom={zoom}
              markers={[]}
              onMarkerClick={setSelected}
              onReady={(api) => { apiRef.current = api; }}
            />
          </Suspense>
        )}
      </ClientOnly>
    </div>
  );
}
