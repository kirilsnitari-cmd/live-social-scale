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

const MapCanvas = lazy(() => import("@/components/map/MapCanvas"));

/**
 * Map filters. The map only ever shows things with a meaningful physical
 * presence, so there is no "Communities" filter: a community usually has no
 * permanent address and would produce an artificial, empty layer. Community
 * discovery lives in Overview; communities still appear here as attribution on
 * their events and on their members' live intents.
 */
type LayerId = "all" | "now" | "people" | "events" | "communities" | "places";

/**
 * Category colour language. A selected filter carries its own meaning through a
 * soft semantic tint — the full brand gradient stays reserved for the central
 * "+" and for genuinely live states, so it keeps feeling special.
 */
const layerChip: Record<LayerId, string> = {
  all: "chip-neutral",
  now: "chip-live",
  people: "chip-social",
  events: "chip-event",
  communities: "chip-violet",
  places: "chip-mint",
};

/**
 * Unselected chips keep a whisper of their own hue instead of all collapsing to
 * the same neutral pill, so the filter row itself reads as the colour system.
 */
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

/** Community mode reuses the same map — only the relevant layers are offered. */
const communityLayers: LayerId[] = ["all", "now", "people", "events"];

type CommunityRef = { id: string; name: string | null; slug: string | null } | null;

/** Supabase can return an embedded row as an object or a single-item array. */
function embedded(value: unknown): CommunityRef {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const r = row as { id?: string; name?: string | null; slug?: string | null };
  return r.id ? { id: r.id, name: r.name ?? null, slug: r.slug ?? null } : null;
}

/**
 * The heart of the product: a real Mapbox canvas centred on the user's active
 * city (detected or manually chosen — never hardcoded) with the LiveSocial
 * glass UI floating on top.
 *
 * There is exactly one map implementation. Passing `communityId` switches it
 * into Community mode: the same component, filtered to one community.
 */
export function LiveMap({
  focusId,
  communityId = null,
  communityName = null,
  initialLayer = "all",
}: {
  focusId?: string | null;
  /** Deep-linked starting layer, e.g. Discover's "See all" switching to Map. */
  initialLayer?: LayerId;
  /** Community mode: only activity belonging to this community is shown. */
  communityId?: string | null;
  communityName?: string | null;
}) {
  const [layer, setLayer] = useState<LayerId>(initialLayer);
  // Sub-filter of the Events layer: all / live now / starting soon / upcoming.
  const [eventStatus, setEventStatus] = useState<"all" | "live" | "soon" | "upcoming">("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState<MapMarker | null>(null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  // Communities browse mode: the map stays visible, a sheet browses the list.
  const [browseScope, setBrowseScope] = useState<"mine" | "city">("city");
  const [focusedCommunity, setFocusedCommunity] = useState<string | null>(null);
  const { t } = useI18n();
  const { city, status, center, zoom } = useCity();
  // One human-readable canonical city name — never "Limassol · Lemesos".
  const cityLabel = cityScope(city?.name)?.canonical ?? city?.name ?? null;
  // Imported public city events (municipality, tourism board, ticketing).
  // Community mode is member activity only, so they are city-scope only.
  const externalEvents = useCityExternalEvents(cityScope(city?.name), !communityId);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const apiRef = useRef<MapApi | null>(null);
  const { user } = useAuth();
  const demoSession = useDemoSession(user?.id);
  const demoMode = SIMULATOR_AVAILABLE && Boolean(demoSession.data?.enabled) && !communityId;
  // Time-based event phases (upcoming → soon → live → past) update on their own.
  const nowTick = useNowTick();
  const previewEnabled = import.meta.env.VITE_MMDM_PREVIEW === "true" && cityLabel === "Moscow" && !communityId;
  const programme = useMmdmProgramme(previewEnabled);
  const venueSessions = useMemo(
    () => previewEnabled ? programme.data?.sessions.filter(s => Date.parse(s.start) > nowTick) ?? [] : [],
    [previewEnabled, programme.data, nowTick],
  );
  // Live/event state changes arrive without a manual refresh.
  useRealtimeMap();

  const browsing = layer === "communities" && !communityId;
  const cityBrowse = useCityCommunityBrowse(city?.name, browsing && browseScope === "city");
  const myBrowse = useMyCommunityBrowse(user?.id, browsing && browseScope === "mine");
  const browseList = browseScope === "mine" ? myBrowse.list : (cityBrowse.data ?? []);
  const browseLoading = browseScope === "mine" ? myBrowse.isLoading : cityBrowse.isLoading;

  /**
   * Communities reach the map ONLY through a real anchor they already store.
   * A community with city-level information only stays in the browse sheet.
   */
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

  const data = useQuery({
    // The city is part of the key: switching cities never reuses another city's markers.
    queryKey: [
      "map",
      "markers",
      user?.id ?? null,
      city?.name ?? null,
      center.lat,
      center.lng,
      communityId,
    ],
    refetchInterval: 60_000,
    // Live surface: refresh on return only when the cached city is stale.
    staleTime: 30_000,
    refetchOnMount: true,

    queryFn: async () => {
      const nowIso = new Date().toISOString();
      // Geographic prefilter: when a city is known, the database narrows rows to
      // the city box BEFORE the limit, so unrelated global activity can never
      // fill the budget and make a busy city look quiet. Without a city the
      // world view stays fully browsable.
      const box = city && !communityId ? cityBoundingBox(center, policy.map.cityRadiusM) : null;

      let liveQuery = supabase
        .from("live_statuses")
        .select(
          "id, user_id, intention, category, expires_at, approx_lat, approx_lng, is_demo, community_id, community:communities(id, name, slug)",
        )
        .eq("is_active", true)
        .gt("expires_at", nowIso);
      // Approximate coordinates only — exact positions never reach the client.
      if (box)
        liveQuery = liveQuery
          .gte("approx_lat", box.minLat)
          .lte("approx_lat", box.maxLat)
          .gte("approx_lng", box.minLng)
          .lte("approx_lng", box.maxLng);

      // Active discovery only: status = active and not ended yet (shared
      // fallback-duration semantics for rows without `ends_at`).
      let eventQuery = supabase
        .from("events")
        .select(
          "id, name, place, city, starts_at, ends_at, capacity, lat, lng, host_id, community_id, visibility, status, show_in_city, community:communities(id, name, slug)",
        )
        .eq("status", "active")
        .or(notEndedOrFilter());

      let placeQuery = supabase
        .from("places")
        .select("id, name, category, city, lat, lng, status")
        .eq("status", "approved");

      if (communityId) {
        liveQuery = liveQuery.eq("community_id", communityId);
        eventQuery = eventQuery.eq("community_id", communityId);
      } else {
        // Community Live belongs to its community only: a community being
        // public never turns member Live activity into city discovery.
        // Filtered server-side, before the limit.
        liveQuery = liveQuery.is("community_id", null);
        // City discovery: public only, and community events only when shared
        // with the city. Being the host does not turn a private or
        // community-only event into city discovery.
        eventQuery = eventQuery.eq("visibility", "public").or(CITY_DISCOVERY_OR);
        if (box) {
          eventQuery = eventQuery
            .gte("lat", box.minLat)
            .lte("lat", box.maxLat)
            .gte("lng", box.minLng)
            .lte("lng", box.maxLng);
          placeQuery = placeQuery
            .gte("lat", box.minLat)
            .lte("lat", box.maxLat)
            .gte("lng", box.minLng)
            .lte("lng", box.maxLng);
        }
      }

      // Communities are not map entities: most have no permanent address, so a
      // community layer would be a map of head offices, not of activity. They
      // reach the map only as attribution on their events and live intents.
      const [statuses, places, events] = await Promise.all([
        liveQuery.order("created_at", { ascending: false }).limit(policy.map.liveLimit),
        // Consumer map: approved venues only. Pending/rejected places are
        // managed by their owner elsewhere and never appear here.
        communityId
          ? Promise.resolve({ data: [] as never[] })
          : placeQuery.limit(policy.map.placeLimit),
        eventQuery.order("starts_at", { ascending: true }).limit(policy.map.eventLimit),
      ]);

      const authorIds = [...new Set((statuses.data ?? []).map((r) => r.user_id))];
      const profiles = authorIds.length
        ? await supabase
            .from("profiles")
            .select("id, display_name, avatar_url, bio, interests")
            .in("id", authorIds)
        : { data: [] };

      const avatars = await resolveAvatars((profiles.data ?? []).map((p) => p.avatar_url));

      return {
        statuses: statuses.data ?? [],
        places: places.data ?? [],
        events: events.data ?? [],
        profiles: profiles.data ?? [],
        avatars,
      };
    },
  });

  const markers = useMemo<MapMarker[]>(() => {
    const profileById = new Map((data.data?.profiles ?? []).map((p) => [p.id, p] as const));
    const avatars = data.data?.avatars ?? new Map<string, string>();

    // Every real entity keeps its own coordinates. Rows without coordinates are
    // dropped — the selected city centre is never used as a fallback position.
    const hasCoords = <T extends { lat: number | null; lng: number | null }>(row: T) =>
      row.lat != null && row.lng != null && Math.abs(row.lat) <= 90 && Math.abs(row.lng) <= 180;

    const live: MapMarker[] = (data.data?.statuses ?? [])
      .filter((row) => row.approx_lat != null && row.approx_lng != null)
      .map((row) => {
        const profile = profileById.get(row.user_id);
        const [activity, intention] = String(row.intention ?? "").split(" · ");
        const community = embedded(row.community);
        return {
          id: row.id,
          kind: "person" as const,
          title: profile?.display_name ?? t("liveMap.k1"),
          activity: categoryLabel(row.category) || activity || t("liveMap.k2"),
          intention: intention ?? row.intention ?? "",
          accent: "live" as const,
          image: (profile?.avatar_url ? avatars.get(profile.avatar_url) : null) ?? null,
          expiresAt: row.expires_at,
          isMine: row.id === focusId,
          interests: profile?.interests ?? [],
          bio: profile?.bio ?? null,
          userId: row.user_id,
          isDemo: Boolean(row.is_demo),
          // A member Live Intent is scoped to a community, never hosted by it.
          communityId: row.community_id ?? null,
          communityName: community?.name ?? null,
          communitySlug: community?.slug ?? null,
          // Only the fuzzed position ever reaches the client.
          lat: row.approx_lat as number,
          lng: row.approx_lng as number,
        };
      });

    const spots: MapMarker[] = (data.data?.places ?? []).filter(hasCoords).map((row) => ({
      id: row.id,
      kind: "place" as const,
      title: row.name,
      activity: categoryLabel(row.category) || t("eventForm.k32"),
      intention: row.city ?? t("liveMap.k4"),
      accent: "social" as const,
      isMine: row.id === focusId,
      lat: row.lat as number,
      lng: row.lng as number,
    }));

    const happenings: MapMarker[] = (data.data?.events ?? [])
      .filter(hasCoords)
      // Final client-side guard: cancelled/ended rows never render as active,
      // and city discovery never renders private or community-only events even
      // when the viewer is the host and RLS lets them read the row.
      .filter((row) => isActiveEvent(row) && (communityId ? true : isCityDiscoverable(row)))
      .map((row) => {
        const phase = eventPhase(row);
        const community = embedded(row.community);
        return {
          id: row.id,
          kind: "event" as const,
          title: row.name,
          activity:
            phase === "live"
              ? t("liveMap.k5")
              : phase === "soon"
                ? t("liveMap.k6")
                : t("createSheet.k3"),
          intention: [row.place, row.city].filter(Boolean).join(" · ") || t("liveMap.k4"),
          accent: "live" as const,
          // The event stays "live" on the map until it ends.
          expiresAt: new Date(eventEndsAtMs(row)).toISOString(),
          emphasis:
            phase === "live" ? ("live" as const) : phase === "soon" ? ("soon" as const) : undefined,
          hostId: row.host_id ?? null,
          // Official community event: attribution travels with the marker.
          communityId: row.community_id ?? null,
          communityName: community?.name ?? null,
          communitySlug: community?.slug ?? null,
          lat: row.lat as number,
          lng: row.lng as number,
        };
      });

    // Imported listings only reach the map with trusted or geocoded coordinates —
    // an approximate city centre is never used as a position.
    const imported: MapMarker[] = communityId
      ? []
      : (externalEvents.data ?? [])
          // City-centre fallbacks are useful in Discover, but are not honest
          // enough for a map pin. Only exact or venue-geocoded rows belong here.
          .filter(
            (row) =>
              row.lat != null &&
              row.lng != null &&
              row.phase !== "finished" &&
              row.coordPrecision !== "city" &&
              row.coordPrecision !== "unknown",
          )
          .map((row) => ({
            id: row.id,
            kind: "external" as const,
            title: row.title,
            activity: t("external.badge"),
            intention:
              [row.venueName, row.city].filter(Boolean).join(" · ") || t("liveMap.k4"),
            accent: "social" as const,
            image: row.imageUrl,
            emphasis:
              row.phase === "live"
                ? ("live" as const)
                : row.phase === "soon"
                  ? ("soon" as const)
                  : undefined,
            externalSource: row.source,
            lat: row.lat as number,
            lng: row.lng as number,
          }));

    // The demo layer only exists in demo mode; a real empty city must look empty.
    const demo = demoMode ? makeDemoMarkers(center) : [];
    const real = [...live, ...spots, ...happenings, ...imported];
    if (venueSessions.length) real.push(venueMarker);
    if (cityLabel === "Moscow" && !communityId) real.push(...vdnhMarkers(nowTick));
    // Geographic scoping: only entities that really sit in the current city view.
    // Community mode is scoped by community_id, so it is not limited by the city.
    // Without a known city the map is still fully browsable: everything the
    // viewer is allowed to see is rendered on the world view. Geolocation is
    // never a precondition for seeing other people's activity.
    const scoped = communityId
      ? real
      : city
        ? real.filter((m) => isWithinCityView(m, center))
        : real;
    return [...demo, ...scoped];
    // `nowTick` is a dependency on purpose: it re-derives event phases on time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.data, externalEvents.data, focusId, center, city, communityId, demoMode, nowTick, venueSessions, cityLabel]);

  const visible = useMemo(() => {
    const kindByLayer: Record<"people" | "places" | "events" | "communities", MapMarker["kind"]> = {
      people: "person",
      places: "place",
      events: "event",
      communities: "community",
    };
    const now = Date.now();

    const pool = layer === "communities" ? communityMarkers : markers;
    return pool.filter((m) => {
      // The Events layer is "things happening", regardless of who published
      // them: member events and imported public events share it.
      const layerKinds =
        layer === "events" ? ["event", "external"] : [kindByLayer[layer as "people"]];
      if (layer !== "all" && layer !== "now" && !layerKinds.includes(m.kind)) return false;
      // "Now" is the live cut of the map: people in the air and events running
      // or about to start. Static venues are never "now".
      if (layer === "now") {
        if (m.kind === "person") {
          if (!m.expiresAt || new Date(m.expiresAt).getTime() < now) return false;
        } else if (m.kind === "event" || m.kind === "external") {
          if (m.emphasis !== "live" && m.emphasis !== "soon") return false;
        } else {
          return false;
        }
      }
      // Event status filter (past events are already excluded upstream).
      if (layer === "events" && eventStatus !== "all") {
        const phase = m.emphasis ?? "upcoming";
        if (phase !== eventStatus) return false;
      }
      return true;
    });
  }, [layer, eventStatus, markers, communityMarkers]);

  // No automatic geolocation: the app is fully browsable without permission.
  // The city comes from a manual pick or from an explicit "use my location".
  const handleReady = useCallback((api: MapApi) => {
    apiRef.current = api;
  }, []);

  const recenter = useCallback(async () => {
    const position = await requestPosition(t("liveMap.k8"));
    if (!position) return;
    const { latitude, longitude } = position.coords;
    setOrigin({ lat: latitude, lng: longitude });
    apiRef.current?.flyTo(latitude, longitude, 14.5);
    // Shows the Mapbox user dot / accuracy circle without a second button.
    apiRef.current?.locate();
  }, [t]);

  /**
   * A search hit becomes map context: an already-rendered marker opens its
   * canonical sheet; anything else just flies the camera to its real point.
   */
  const handleSearchHit = useCallback(
    (hit: SearchHit) => {
      const marker = markers.find((m) => m.id === hit.id);
      if (marker) {
        apiRef.current?.flyTo(marker.lat, marker.lng, 15.5);
        setSelected(marker);
        setSearchOpen(false);
        return;
      }
      if (hit.lat == null || hit.lng == null) return;
      apiRef.current?.flyTo(hit.lat, hit.lng, 14.5);
      setSearchOpen(false);
    },
    [markers],
  );

  const importedOnMap = markers.filter((marker) => marker.kind === "external" && marker.id !== venueMarker.id && !marker.id.startsWith("vdnh:")).length;
  const importedTotal = externalEvents.data?.length ?? 0;

  return (
    <div className="map-night relative h-[100dvh] w-full overflow-hidden bg-night-indigo">
      <div className="map-dusk-glow pointer-events-none absolute inset-0 z-[1]" aria-hidden />
      <ClientOnly fallback={null}>
        <Suspense fallback={null}>
          <MapCanvas
            markers={visible}
            focusId={focusId ?? null}
            selectedId={selected?.id ?? null}
            onSelect={(marker) => {
              if (marker.kind === "community") {
                setFocusedCommunity(marker.id);
                return;
              }
              setSelected(marker);
            }}
            onReady={handleReady}
            onUserPosition={setOrigin}
            initialCenter={center}
            initialZoom={zoom}
          />
        </Suspense>
      </ClientOnly>

      {/* Top controls. Hidden while the search overlay owns the top of the
          screen, so the two never stack on top of each other. */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 space-y-2",
          searchOpen && "invisible",
        )}
      >
        <div className="map-glass pointer-events-auto flex items-center gap-2.5 rounded-3xl px-3.5 py-2.5 transition-all duration-200">
          <BrandMark className="size-8" glow alt="" />
          <button
            type="button"
            className="min-w-0 flex-1 text-left"
            aria-label={t("city.changeCity")}
            onClick={() => setCityPickerOpen(true)}
          >
            <p className="flex items-center gap-1 truncate text-sm font-semibold text-night-foreground">
              {status === "detecting" ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  {t("city.detecting")}
                </>
              ) : (
                <>
                  <span className="truncate">{cityLabel || t("city.unknownCity")}</span>
                  <ChevronDown className="size-4 shrink-0 text-night-muted" aria-hidden />
                </>
              )}
            </p>
            <p className="text-[0.7rem] text-night-muted">
              {communityId ? t("map.communityScope") : t("map.cityScope")} ·{" "}
              {t("map.activePoints", { count: visible.length })}
              {demoMode ? ` · ${t("map.demoCity")}` : ""}
            </p>
          </button>
          <span className="text-live flex items-center gap-2 text-[0.68rem] font-bold tracking-wide uppercase">
            <span className="live-status-dot bg-live size-2.5 rounded-full" aria-hidden />
            live
          </span>
          {/* One global bell — shared component, shared unread state. */}
          <NotificationBell indicator="dot" className="size-8" />
          {/* One global search for the whole product (see GlobalSearchSheet). */}
          <button
            type="button"
            aria-label={t("common.search")}
            className="press grid size-9 shrink-0 place-items-center rounded-2xl text-night-foreground"
            onClick={() => setSearchOpen(true)}
          >
            <Search className="size-5" strokeWidth={2} aria-hidden />
          </button>
        </div>


        {/* Community context bar. Creation stays in the central "+" (which is
            already preset to this community), so no create actions are repeated
            here — only the context itself and one clear escape. */}
        {communityId ? (
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-gradient-live px-3 py-2 text-live-foreground shadow-sm">
            <Radio className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[0.6rem] font-semibold tracking-wide uppercase opacity-80">
                {t("map.communityActivity")}
              </span>
              <span className="block truncate text-sm font-semibold">
                {communityName || t("createSheet.k6")}
              </span>
            </span>
            <Link
              to="/"
              className="shrink-0 rounded-full bg-surface/20 px-2.5 py-1 text-[0.7rem] font-semibold whitespace-nowrap"
            >
              {t("map.cityScope")}
            </Link>
          </div>
        ) : null}

        {demoMode ? (
          <div className="surface-float pointer-events-auto flex items-center gap-2 rounded-2xl border-amber-400/40 px-3 py-1.5 text-[0.65rem] font-semibold tracking-wide text-amber-300 uppercase">
            <span className="size-1.5 animate-pulse rounded-full bg-amber-300" aria-hidden />
            {t("map.demoMode")}
          </div>
        ) : null}

        <div className="pointer-events-auto flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
          {layers
            .filter((item) => !communityId || communityLayers.includes(item.id))
            .map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={layer === item.id}
                onClick={() => setLayer(item.id)}
                className={cn(
                  "press shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200",
                  layer === item.id ? layerChip[item.id] : layerChipIdle[item.id],
                )}
              >
                {t(item.labelKey)}
              </button>
            ))}
        </div>

        {layer === "events" ? (
          <div className="pointer-events-auto flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
            {(
              [
                { id: "all", label: t("liveMap.k10") },
                { id: "live", label: t("liveMap.k11") },
                { id: "soon", label: t("liveMap.k12") },
                { id: "upcoming", label: t("liveMap.k13") },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={eventStatus === item.id}
                onClick={() => setEventStatus(item.id)}
                className={cn(
                  "press shrink-0 rounded-full px-3 py-1 text-[0.7rem] font-semibold transition-all duration-200",
                  eventStatus === item.id
                    ? item.id === "live" || item.id === "soon"
                      ? "chip-live"
                      : item.id === "all"
                        ? "chip-neutral"
                        : "chip-event"
                    : "chip-idle",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        {layer === "events" && importedTotal > importedOnMap ? (
          <a
            href="/communities#public-events"
            className="map-glass pointer-events-auto flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.68rem] font-semibold text-night-foreground"
          >
            <span>{t("map.eventCoverage", { shown: importedOnMap, total: importedTotal })}</span>
            <span className="text-social">{t("map.viewAll")} →</span>
          </a>
        ) : null}

      </div>

      {/* Empty city: an opportunity, never a dead screen — and never while the
          search overlay owns the screen. Deliberately small. */}
      {!data.isLoading && !(previewEnabled && programme.isLoading) && visible.length === 0 && !searchOpen && !browsing ? (
        <div className="pointer-events-auto absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center px-6">
          {communityId ? (
            /* Community context: no city-wide onboarding here, just a calm state. */
            <div className="surface-float max-w-[17rem] rounded-3xl px-4 py-3 text-center">
              <p className="text-sm font-semibold">{t("map.communityQuietTitle")}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t("map.communityQuietBody")}</p>
            </div>
          ) : (
            <EmptyCityState cityName={cityLabel ?? undefined} />
          )}
        </div>
      ) : null}

      {/* One stable control stack: custom zoom plus the sole visible location button. */}
      <div
        className={cn(
          "map-control-stack absolute right-4 z-10 flex flex-col items-center gap-3",
          browsing ? "top-44" : "bottom-[calc(6.75rem+env(safe-area-inset-bottom))]",
        )}
      >
        <div className="map-zoom-control grid overflow-hidden rounded-2xl" role="group" aria-label={t("map.zoomControls")}>
          <button type="button" aria-label={t("map.zoomIn")} onClick={() => apiRef.current?.zoomIn()}>
            <Plus className="size-4" aria-hidden />
          </button>
          <button type="button" aria-label={t("map.zoomOut")} onClick={() => apiRef.current?.zoomOut()}>
            <Minus className="size-4" aria-hidden />
          </button>
        </div>
        <button
          type="button"
          aria-label={t("map.recenter")}
          aria-pressed={Boolean(origin)}
          onClick={() => void recenter()}
          className="map-location-control grid size-[3.375rem] place-items-center rounded-full text-night-foreground transition-transform duration-200 active:scale-95"
        >
          <Locate
            className={cn("size-5", origin ? "text-soft-blue" : "text-night-muted")}
            aria-hidden
          />
        </button>
      </div>

      {/* Live/meeting activity surfaces here while the map is the visible screen. */}

      {browsing ? (
        <CommunityBrowseSheet
          scope={browseScope}
          onScopeChange={(next) => {
            setBrowseScope(next);
            setFocusedCommunity(null);
          }}
          communities={browseList}
          loading={browseLoading}
          selectedId={focusedCommunity}
          onFocus={(community: BrowseCommunity) => {
            if (community.lat == null || community.lng == null) return;
            setFocusedCommunity(community.id);
            apiRef.current?.flyTo(community.lat, community.lng, 14.5);
          }}
        />
      ) : null}

      {/* ONE global search for the product — an overlay, so closing it restores
          the exact map state (layer, camera, sheets) the user left behind. */}
      <GlobalSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        cityName={city?.name ?? null}
        center={center}
        layer={layer}
        onShowOnMap={handleSearchHit}
      />

      {selected?.id === venueMarker.id && programme.data && venueSessions.length > 0 && (
        <MmdmVenueSheet sessions={venueSessions} updated={programme.data.updated} onClose={() => setSelected(null)} />
      )}
      {selected?.id.startsWith("vdnh:") && (
        <VdnhListingSheet marker={selected} onClose={() => setSelected(null)} />
      )}
      <MarkerSheet
        marker={selected?.id === venueMarker.id || selected?.id.startsWith("vdnh:") ? null : selected}
        origin={origin ?? center}
        onOpenChange={(open) => !open && setSelected(null)}
      />

      <CityPicker open={cityPickerOpen} onOpenChange={setCityPickerOpen} />
    </div>
  );
}
