import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Locate, Loader2, Radio, Search, X } from "lucide-react";

import { BrandMark } from "@/components/brand/BrandMark";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { Button } from "@/components/ui/button";

import { MarkerSheet } from "@/components/map/MarkerSheet";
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
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MapMarker | null>(null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  // Communities browse mode: the map stays visible, a sheet browses the list.
  const [browseScope, setBrowseScope] = useState<"mine" | "city">("city");
  const [focusedCommunity, setFocusedCommunity] = useState<string | null>(null);
  const { t } = useI18n();
  const { city, status, center, zoom } = useCity();
  // One human-readable canonical city name — never "Limassol · Lemesos".
  const cityLabel = cityScope(city?.name)?.canonical ?? city?.name ?? null;
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const apiRef = useRef<MapApi | null>(null);
  const { user } = useAuth();
  const demoSession = useDemoSession(user?.id);
  const demoMode = SIMULATOR_AVAILABLE && Boolean(demoSession.data?.enabled) && !communityId;
  // Time-based event phases (upcoming → soon → live → past) update on their own.
  const nowTick = useNowTick();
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

    // The demo layer only exists in demo mode; a real empty city must look empty.
    const demo = demoMode ? makeDemoMarkers(center) : [];
    const real = [...live, ...spots, ...happenings];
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
  }, [data.data, focusId, center, city, communityId, demoMode, nowTick]);

  // Typing must not block the main thread: filtering (and therefore the marker
  // layer update) runs on a deferred copy of the query.
  const deferredQuery = useDeferredValue(query);

  const visible = useMemo(() => {
    const kindByLayer: Record<"people" | "places" | "events" | "communities", MapMarker["kind"]> = {
      people: "person",
      places: "place",
      events: "event",
      communities: "community",
    };
    const needle = deferredQuery.trim().toLowerCase();
    const now = Date.now();

    const pool = layer === "communities" ? communityMarkers : markers;
    return pool.filter((m) => {
      if (layer !== "all" && layer !== "now" && m.kind !== kindByLayer[layer]) return false;
      // "Now" is the live cut of the map: people in the air and events running
      // or about to start. Static venues are never "now".
      if (layer === "now") {
        if (m.kind === "person") {
          if (!m.expiresAt || new Date(m.expiresAt).getTime() < now) return false;
        } else if (m.kind === "event") {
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
      if (!needle) return true;
      return [m.title, m.activity, m.intention, ...(m.interests ?? [])]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [layer, eventStatus, markers, communityMarkers, deferredQuery]);

  const results = useMemo(
    () => (deferredQuery.trim() ? visible.slice(0, 6) : []),
    [deferredQuery, visible],
  );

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

  const focusMarker = useCallback((marker: MapMarker) => {
    apiRef.current?.flyTo(marker.lat, marker.lng, 15.5);
    setSelected(marker);
    setSearchOpen(false);
    setQuery("");
  }, []);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      <div className="bg-surface ambient-brand absolute inset-0" aria-hidden />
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

      {/* Top controls */}
      <div className="pointer-events-none absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] space-y-2">
        <div className="surface-float pointer-events-auto flex items-center gap-3 rounded-3xl px-4 py-3 transition-all duration-200">
          <BrandMark className="size-7" alt="" />
          {searchOpen ? (
            <>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("map.searchPlaceholder")}
                aria-label={t("map.searchPlaceholder")}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
              <button
                type="button"
                aria-label={t("map.closeSearch")}
                onClick={() => {
                  setSearchOpen(false);
                  setQuery("");
                }}
              >
                <X className="size-4 text-muted-foreground" aria-hidden />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                aria-label={t("city.changeCity")}
                onClick={() => setCityPickerOpen(true)}
              >
                <p className="flex items-center gap-1 truncate text-sm font-semibold">
                  {status === "detecting" ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      {t("city.detecting")}
                    </>
                  ) : (
                    <>
                      <span className="truncate">{cityLabel || t("city.unknownCity")}</span>
                      <ChevronDown
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    </>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {communityId ? t("map.communityScope") : t("map.cityScope")} ·{" "}
                  {t("map.activePoints", { count: visible.length })}
                  {demoMode ? ` · ${t("map.demoCity")}` : ""}
                </p>
              </button>
              <span className="text-live flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-wide uppercase">
                <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
                live
              </span>
              {/* One global bell — shared component, shared unread state. */}
              <NotificationBell indicator="dot" className="size-9" />
              <button
                type="button"
                aria-label={t("common.search")}
                className="grid size-9 shrink-0 place-items-center rounded-2xl"
                onClick={() => setSearchOpen(true)}
              >
                <Search className="size-4 text-muted-foreground" aria-hidden />
              </button>
            </>
          )}
        </div>

        {searchOpen && query.trim() ? (
          <div className="surface-float pointer-events-auto space-y-1 rounded-3xl p-2">
            {results.length ? (
              results.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() => focusMarker(item)}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors duration-200 hover:bg-muted"
                >
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      item.accent === "live" ? "bg-live" : "bg-social",
                    )}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{item.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.activity}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              /* A failed search is not an empty city — keep it small and local. */
              <div className="space-y-2 px-3 py-2 text-left">
                <p className="text-sm font-semibold">
                  {t("map.noResultsFor", { query: query.trim() })}
                </p>
                <p className="text-xs text-muted-foreground">{t("map.tryAnother")}</p>
                <Button variant="glass" size="sm" onClick={() => setQuery("")}>
                  {t("map.clearSearch")}
                </Button>
              </div>
            )}
          </div>
        ) : null}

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
                onClick={() => setLayer(item.id)}
                className={cn(
                  "surface-float shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200",
                  layer === item.id ? layerChip[item.id] : "text-muted-foreground",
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
                  "surface-float shrink-0 rounded-full px-3 py-1 text-[0.7rem] font-semibold transition-all duration-200",
                  eventStatus === item.id
                    ? item.id === "live" || item.id === "soon"
                      ? "chip-live"
                      : item.id === "all"
                        ? "chip-neutral"
                        : "chip-event"
                    : "text-muted-foreground",
                )}

              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Empty city: an opportunity, never a dead screen — and never while searching.
          Deliberately small so the map itself stays the screen. */}
      {!data.isLoading && visible.length === 0 && !query.trim() && !browsing ? (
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


      {/* The only location control on the map. Neutral until we know where you are. */}
      <button
        type="button"
        aria-label={t("map.recenter")}
        aria-pressed={Boolean(origin)}
        onClick={() => void recenter()}
        className={cn(
          "surface-float absolute right-3 grid size-11 place-items-center rounded-2xl transition-transform duration-200 active:scale-95",
          browsing ? "top-44" : "bottom-40",
        )}
      >
        <Locate
          className={cn("size-4", origin ? "text-social" : "text-muted-foreground")}
          aria-hidden
        />
      </button>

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

      <MarkerSheet
        marker={selected}
        origin={origin ?? center}
        onOpenChange={(open) => !open && setSelected(null)}
      />

      <CityPicker open={cityPickerOpen} onOpenChange={setCityPickerOpen} />
    </div>
  );
}
