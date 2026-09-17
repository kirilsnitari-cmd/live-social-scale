/**
 * ONE global LiveSocial search, owned by the Map.
 *
 * Everything here reads the SAME rows the product already exposes:
 *   communities — `discover_communities` (city discovery, visible_in_city only)
 *                 plus the viewer's own collection (ownership / membership).
 *   events      — public + active + not ended + city-discoverable.
 *   people      — city Live rows (global Live only) with approximate positions.
 *   places      — approved venues.
 *
 * No new tables, no new RPC, no service role: the search is a text filter over
 * data the viewer can already see, so RLS stays the only source of truth.
 * By-link communities, community-only events, private events and exact Live
 * coordinates are never reachable from here.
 */
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";
import { cityScope } from "@/lib/city-scope";
import { CITY_DISCOVERY_OR, isCityDiscoverable, notEndedOrFilter } from "@/lib/event-scope";
import { eventCoverSrc, fetchEventCommunities } from "@/lib/event-community";
import { eventPhase } from "@/lib/agenda";
import { cityBoundingBox } from "@/lib/geo";
import { policy } from "@/lib/policy";
import { categoryLabel } from "@/config/liveActivities";
import { interestLabel } from "@/config/interests";
import { useMyCommunityCollection } from "@/lib/my-communities";
import { memberCountLabel, type Locale } from "@/i18n";

export type SearchKind = "community" | "event" | "person" | "place";

export type SearchHit = {
  kind: SearchKind;
  id: string;
  title: string;
  /** One short human line: category · members / time · place / interests. */
  subtitle: string;
  image: string | null;
  slug?: string | null;
  /** Real coordinates only (approximate for people) — never invented. */
  lat: number | null;
  lng: number | null;
  /** Present when the hit is genuinely live/now, so the row can signal it. */
  live?: boolean;
  /** Imported public listing — opens `/x/{id}`, never the member event page. */
  external?: boolean;
};

export type SearchResults = Record<SearchKind, SearchHit[]>;

const EMPTY: SearchResults = { community: [], event: [], person: [], place: [] };

/** PostgREST `or()` filters are a mini-language: keep the needle inert. */
function sanitize(value: string) {
  return value.replace(/[,()%*"'\\]/g, " ").trim();
}

function matches(needle: string, ...fields: (string | null | undefined)[]) {
  return fields.some((field) => (field ?? "").toLowerCase().includes(needle));
}

/**
 * Grouped cross-category results for one free-text query.
 *
 * `t` and `locale` are only used to build human subtitles; nothing here is
 * cached per-locale, so switching language re-renders without refetching.
 */
export function useGlobalSearch({
  query,
  cityName,
  center,
  userId,
  locale,
  t,
}: {
  query: string;
  cityName?: string | null;
  center?: { lat: number; lng: number } | null;
  userId?: string | null;
  locale: Locale;
  t: (key: string, vars?: Record<string, string | number>) => string;
}) {
  const needle = query.trim().toLowerCase();
  const enabled = needle.length >= 2;
  const scope = cityScope(cityName);
  const safe = sanitize(needle);
  // The viewer's own communities are already cached by Profile — reused here so
  // "my" communities stay findable even when they are not city-discoverable.
  const mine = useMyCommunityCollection(userId ?? undefined);

  const remote = useQuery({
    queryKey: ["search", "global", scope?.canonical ?? cityName ?? null, safe],
    enabled: enabled && safe.length >= 2,
    staleTime: 20_000,
    queryFn: async (): Promise<SearchResults> => {
      const like = `%${safe}%`;
      const box = center ? cityBoundingBox(center, policy.map.cityRadiusM) : null;

      const communityReq = supabase.rpc("discover_communities", {
        _cities: scope ? scope.aliases : undefined,
        _limit: 40,
      });

      let eventReq = supabase
        .from("events")
        .select(
          "id, name, place, city, starts_at, ends_at, cover_url, community_id, visibility, status, show_in_city, lat, lng",
        )
        .eq("visibility", "public")
        .eq("status", "active")
        .or(CITY_DISCOVERY_OR)
        .or(notEndedOrFilter())
        .or(`name.ilike.${like},place.ilike.${like},description.ilike.${like},city.ilike.${like}`)
        .order("starts_at", { ascending: true })
        .limit(20);
      if (scope) eventReq = eventReq.limit(20);

      // Imported public city events are part of "what's on", so they belong in
      // the same Events group — flagged, so the row opens the external page.
      const externalReq = supabase
        .from("external_events")
        .select(
          "id, title, venue_name, city, starts_at, ends_at, lat, lng, source, source_image_url, category",
        )
        .eq("is_published", true)
        .eq("status", "active")
        .gte("starts_at", new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString())
        .or(`title.ilike.${like},venue_name.ilike.${like},city.ilike.${like},address.ilike.${like}`)
        .order("starts_at", { ascending: true })
        .limit(12);

      const placeReq = supabase
        .from("places")
        .select("id, name, category, city, address, cover_url, lat, lng")
        .eq("status", "approved")
        .or(`name.ilike.${like},category.ilike.${like},address.ilike.${like}`)
        .limit(12);

      let liveReq = supabase
        .from("live_statuses")
        .select("id, user_id, intention, category, approx_lat, approx_lng, expires_at")
        // Global discovery only: community Live never leaves its community.
        .is("community_id", null)
        .eq("is_active", true)
        .gt("expires_at", new Date().toISOString());
      if (box)
        liveReq = liveReq
          .gte("approx_lat", box.minLat)
          .lte("approx_lat", box.maxLat)
          .gte("approx_lng", box.minLng)
          .lte("approx_lng", box.maxLng);

      const [communityRes, eventRes, externalRes, placeRes, liveRes] = await Promise.all([
        communityReq,
        eventReq,
        externalReq,
        placeReq,
        liveReq.limit(80),
      ]);

      type DiscoverRow = {
        id: string;
        slug: string | null;
        name: string;
        description: string | null;
        category: string | null;
        cover_url: string | null;
        member_count: number;
        lat: number | null;
        lng: number | null;
        live_now: number | null;
      };

      const communityRows = ((communityRes.data as unknown as DiscoverRow[]) ?? []).filter((row) =>
        matches(needle, row.name, row.category, categoryLabel(row.category ?? ""), row.description),
      );

      const eventRows = (eventRes.data ?? []).filter(
        (row) => isCityDiscoverable(row) && matches(needle, row.name, row.place, row.city),
      );

      // People are reachable only through their public Live intent.
      const liveRows = (liveRes.data ?? []).filter(
        (row) => row.approx_lat != null && row.approx_lng != null,
      );
      const profileRows = liveRows.length
        ? ((
            await supabase
              .from("profiles")
              .select("id, display_name, avatar_url, interests")
              .in("id", [...new Set(liveRows.map((row) => row.user_id))])
          ).data ?? [])
        : [];
      const profileById = new Map(profileRows.map((row) => [row.id, row] as const));

      const [communityCovers, eventCommunities, eventCovers, placeCovers, avatars] =
        await Promise.all([
          resolveAvatars(communityRows.map((row) => row.cover_url)),
          fetchEventCommunities(eventRows.map((row) => row.community_id)),
          resolveAvatars(eventRows.map((row) => row.cover_url)),
          resolveAvatars((placeRes.data ?? []).map((row) => row.cover_url)),
          resolveAvatars(profileRows.map((row) => row.avatar_url)),
        ]);

      const community: SearchHit[] = communityRows.slice(0, 8).map((row) => ({
        kind: "community",
        id: row.id,
        slug: row.slug,
        title: row.name,
        subtitle: [categoryLabel(row.category ?? ""), memberCountLabel(row.member_count, locale)]
          .filter(Boolean)
          .join(" · "),
        image: (row.cover_url ? communityCovers.get(row.cover_url) : null) ?? null,
        lat: row.lat,
        lng: row.lng,
        live: (row.live_now ?? 0) > 0,
      }));

      const event: SearchHit[] = eventRows.slice(0, 8).map((row) => {
        const phase = eventPhase(row);
        return {
          kind: "event" as const,
          id: row.id,
          title: row.name,
          subtitle: [
            phase === "live" ? t("liveMap.k5") : phase === "soon" ? t("liveMap.k6") : null,
            new Date(row.starts_at).toLocaleString(undefined, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            }),
            row.place,
          ]
            .filter(Boolean)
            .join(" · "),
          image: eventCoverSrc(
            (row.cover_url ? eventCovers.get(row.cover_url) : null) ?? null,
            row.community_id ? eventCommunities.get(row.community_id) : null,
          ),
          lat: row.lat,
          lng: row.lng,
          live: phase === "live",
        };
      });

      const externalHits: SearchHit[] = (externalRes.data ?? [])
        .filter((row) => matches(needle, row.title, row.venue_name, row.city))
        .slice(0, 6)
        .map((row) => {
          const phase = eventPhase(row as { starts_at: string; ends_at: string | null });
          return {
            kind: "event" as const,
            id: row.id,
            title: row.title,
            subtitle: [
              t("external.badge"),
              new Date(row.starts_at).toLocaleString(undefined, {
                day: "numeric",
                month: "short",
              }),
              row.venue_name ?? row.city,
            ]
              .filter(Boolean)
              .join(" · "),
            image: row.source_image_url,
            lat: row.lat,
            lng: row.lng,
            live: phase === "live",
            external: true,
          };
        });

      const person: SearchHit[] = liveRows
        .map((row) => {
          const profile = profileById.get(row.user_id);
          const interests = (profile?.interests ?? []).map((id: string) => interestLabel(id));
          return {
            kind: "person" as const,
            id: row.id,
            title: profile?.display_name ?? t("liveMap.k1"),
            subtitle:
              [categoryLabel(row.category ?? ""), ...interests].filter(Boolean).slice(0, 3).join(" · ") ||
              String(row.intention ?? ""),
            image: (profile?.avatar_url ? avatars.get(profile.avatar_url) : null) ?? null,
            // Approximate position only.
            lat: row.approx_lat as number,
            lng: row.approx_lng as number,
            live: true,
            _match: [profile?.display_name, row.intention, row.category, ...interests],
          };
        })
        .filter((hit) => matches(needle, ...hit._match))
        .slice(0, 6)
        .map(({ _match: _ignored, ...hit }) => hit);

      const place: SearchHit[] = (placeRes.data ?? []).slice(0, 8).map((row) => ({
        kind: "place",
        id: row.id,
        title: row.name,
        subtitle: [categoryLabel(row.category ?? ""), row.address ?? row.city]
          .filter(Boolean)
          .join(" · "),
        image: (row.cover_url ? placeCovers.get(row.cover_url) : null) ?? null,
        lat: row.lat,
        lng: row.lng,
      }));

      // Member events first: LiveSocial activity is the product, imported
      // listings are context.
      return { community, event: [...event, ...externalHits], person, place };
    },
  });

  // The viewer's own communities are merged in without a second network call.
  const results: SearchResults = enabled
    ? (() => {
        const base = remote.data ?? EMPTY;
        const seen = new Set(base.community.map((hit) => hit.id));
        const own: SearchHit[] = (mine.data ?? [])
          .filter(
            (row) =>
              !seen.has(row.id) &&
              matches(needle, row.name, row.category, categoryLabel(row.category ?? "")),
          )
          .slice(0, 4)
          .map((row) => ({
            kind: "community" as const,
            id: row.id,
            slug: row.slug,
            title: row.name,
            subtitle: [categoryLabel(row.category ?? ""), memberCountLabel(row.member_count, locale)]
              .filter(Boolean)
              .join(" · "),
            image: row.cover_src ?? null,
            lat: null,
            lng: null,
          }));
        return { ...base, community: [...own, ...base.community] };
      })()
    : EMPTY;

  const total =
    results.community.length + results.event.length + results.person.length + results.place.length;

  return { enabled, results, total, isLoading: enabled && remote.isLoading };
}
