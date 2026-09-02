/**
 * Community browsing FROM THE MAP.
 *
 * The map stays the visual context: this module only answers "which communities
 * belong to the current scope, and which of them have a real map anchor?".
 *
 *   For me      — ownership / host / membership, from existing personal data.
 *   In the city — `discover_communities`, i.e. discoverability = visible_in_city.
 *
 * Nothing here widens visibility: the city list is the same security-definer
 * teaser Overview already uses, and the personal list is the same membership
 * data the profile uses.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";
import { cityScope } from "@/lib/city-scope";
import { useMyCommunitiesOverview } from "@/lib/community-live";

export type BrowseCommunity = {
  id: string;
  slug: string | null;
  name: string;
  category: string | null;
  city: string | null;
  cover_url: string | null;
  /** Signed, renderable cover — covers live in a private bucket. */
  cover_src: string | null;
  description: string | null;
  member_count: number;
  join_policy: string;
  discoverability: string | null;
  /** Optional real anchor. Never invented — a null stays null. */
  lat: number | null;
  lng: number | null;
  liveNow: number;
  nextEvent: { id: string; name: string; starts_at: string } | null;
  /** Present only in the "For me" scope. */
  relation?: "owner" | "host" | "member" | "pending";
};

type DiscoverRow = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  category: string | null;
  city: string | null;
  cover_url: string | null;
  lat: number | null;
  lng: number | null;
  member_count: number;
  join_policy: string;
  discoverability: string;
  live_now: number | null;
  next_event: { id: string; name: string; starts_at: string } | null;
};

/** Activity first, then upcoming, then everything else (still discoverable). */
function rank(row: BrowseCommunity): number {
  if (row.liveNow > 0) return 0;
  if (row.nextEvent) return 1;
  return 2;
}

export function useCityCommunityBrowse(cityName: string | null | undefined, enabled: boolean) {
  const scope = cityScope(cityName);
  return useQuery({
    queryKey: ["communities", "browse", "city", scope?.canonical ?? cityName ?? null],
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<BrowseCommunity[]> => {
      const { data, error } = await supabase.rpc("discover_communities", {
        _cities: scope ? scope.aliases : undefined,
        _limit: 40,
      });
      if (error) throw error;
      const rows = (data as unknown as DiscoverRow[]) ?? [];
      const covers = await resolveAvatars(rows.map((row) => row.cover_url));
      return rows
        .map((row) => ({
          id: row.id,
          slug: row.slug,
          name: row.name,
          category: row.category,
          city: row.city,
          cover_url: row.cover_url,
          cover_src: (row.cover_url ? covers.get(row.cover_url) : null) ?? null,
          description: row.description,
          member_count: row.member_count,
          join_policy: row.join_policy,
          discoverability: row.discoverability,
          lat: row.lat ?? null,
          lng: row.lng ?? null,
          liveNow: Number(row.live_now ?? 0),
          nextEvent: row.next_event ?? null,
        }))
        .sort((a, b) => rank(a) - rank(b) || b.member_count - a.member_count);
    },
  });
}

/** "For me": the user's own social world, never city-wide discovery. */
export function useMyCommunityBrowse(userId: string | null | undefined, enabled: boolean) {
  const overview = useMyCommunitiesOverview(enabled ? userId : null);
  const list = useMemo<BrowseCommunity[]>(() => {
    const rows = [...(overview.data?.managing ?? []), ...(overview.data?.joined ?? [])];
    return rows
      .map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        category: row.category,
        city: row.city,
        cover_url: row.cover_url,
        cover_src: row.cover_src ?? null,
        description: null,
        member_count: row.member_count,
        join_policy: "open",
        discoverability: null,
        lat: row.lat ?? null,
        lng: row.lng ?? null,
        liveNow: 0,
        nextEvent: row.next,
        relation: row.relation,
      }))
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          Number(b.relation === "owner") - Number(a.relation === "owner") ||
          a.name.localeCompare(b.name),
      );
  }, [overview.data]);

  return { ...overview, list };
}
