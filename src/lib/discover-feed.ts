/**
 * Discover ranking — one centralized, explainable answer to
 * "what is worth opening or doing around me right now?".
 *
 * Discover is NOT a second map and NOT a directory: it is a small ranked feed
 * built from data the viewer can already see. Every source here reuses the
 * existing scoped queries, so no privacy rule changes:
 *
 *   events      — `useCityEvents`: public + active + not ended + city-discoverable.
 *   live people — `useCityLivePeople`: global Live only, approximate coordinates.
 *   communities — `useCityCommunityBrowse`: `discover_communities` (visible_in_city).
 *
 * Ranking order is fixed and deterministic (no ML):
 *   ACTIVE NOW > STARTING SOON > NEARBY > INTEREST MATCH > MY COMMUNITY > FRESHNESS
 */
import { useMemo } from "react";

import type { BrowseCommunity } from "@/lib/community-browse";
import type { DiscoveryEvent, DiscoveryLivePerson } from "@/lib/discovery";

/** Items shown in "Starting soon": today, or within the next few hours. */
const SOON_WINDOW_MS = 12 * 60 * 60 * 1000;
/** "Fresh" Live/community activity for the freshness signal. */
const FRESH_MS = 60 * 60 * 1000;

export type DiscoverInput = {
  events: DiscoveryEvent[];
  people: DiscoveryLivePerson[];
  communities: BrowseCommunity[];
  /** Interest / category ids from the viewer's profile. */
  interests: string[];
  /** Community ids the viewer belongs to (or manages). */
  myCommunityIds: Set<string>;
  /** Event ids the viewer already has in their agenda. */
  myEventIds: Set<string>;
  now?: number;
};

export type DiscoverFeed = {
  happeningNow: DiscoveryEvent[];
  livePeople: DiscoveryLivePerson[];
  startingSoon: DiscoveryEvent[];
  forYouEvents: DiscoveryEvent[];
  forYouCommunities: BrowseCommunity[];
  activeCommunities: BrowseCommunity[];
  nearbyEvents: DiscoveryEvent[];
  nearbyCommunities: BrowseCommunity[];
  /** True when nothing above carries any content at all. */
  quiet: boolean;
};

function matchesInterest(interests: string[], ...fields: (string | null | undefined)[]) {
  if (!interests.length) return false;
  const haystack = fields
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return interests.some((id) => id && haystack.includes(id.toLowerCase()));
}

/** Lower score = higher in the list. Distance is a soft tiebreaker, not a filter. */
function eventScore(event: DiscoveryEvent, input: Required<Pick<DiscoverInput, "now">> & DiscoverInput) {
  const starts = new Date(event.starts_at).getTime();
  let score = 0;
  score += event.phase === "live" ? 0 : event.phase === "soon" ? 1_000 : 2_000;
  // Starting soon: sooner is better (minutes, capped).
  score += Math.min(720, Math.max(0, Math.round((starts - input.now) / 60_000)));
  if (matchesInterest(input.interests, event.name, event.place)) score -= 250;
  if (event.community_id && input.myCommunityIds.has(event.community_id)) score -= 400;
  if (event.going > 0) score -= Math.min(60, event.going * 10);
  return score;
}

function communityScore(community: BrowseCommunity, input: DiscoverInput) {
  let score = 0;
  score += community.liveNow > 0 ? 0 : community.nextEvent ? 1_000 : 3_000;
  if (community.nextEvent)
    score += Math.min(
      720,
      Math.max(0, Math.round((new Date(community.nextEvent.starts_at).getTime() - (input.now ?? Date.now())) / 60_000)),
    );
  if (matchesInterest(input.interests, community.category, community.name, community.description))
    score -= 250;
  if (input.myCommunityIds.has(community.id)) score -= 200;
  score -= Math.min(80, community.member_count);
  return score;
}

function personScore(person: DiscoveryLivePerson, input: DiscoverInput) {
  let score = 0;
  if (person.distanceM != null) score += Math.min(600, Math.round(person.distanceM / 100));
  if (matchesInterest(input.interests, person.category, person.intention, ...person.interests))
    score -= 250;
  const age = (input.now ?? Date.now()) - new Date(person.startedAt).getTime();
  if (age < FRESH_MS) score -= 100;
  return score;
}

/**
 * Builds the whole Discover screen in one pass, including dedupe: an item shown
 * in a higher section is never repeated lower down.
 */
export function buildDiscoverFeed(raw: DiscoverInput): DiscoverFeed {
  const input = { ...raw, now: raw.now ?? Date.now() };
  const used = new Set<string>();
  const take = <T extends { id: string }>(rows: T[], limit: number) => {
    const out: T[] = [];
    for (const row of rows) {
      if (used.has(row.id)) continue;
      used.add(row.id);
      out.push(row);
      if (out.length >= limit) break;
    }
    return out;
  };

  const ranked = [...input.events].sort((a, b) => eventScore(a, input) - eventScore(b, input));

  // 1. ACTIVE NOW — events genuinely running.
  const happeningNow = take(
    ranked.filter((event) => event.phase === "live"),
    4,
  );

  // Live people are their own list (intentions, not a directory).
  const livePeople = [...input.people].sort((a, b) => personScore(a, input) - personScore(b, input)).slice(0, 4);

  // 2. STARTING SOON — today / next few hours, soonest first.
  const startingSoon = take(
    ranked.filter((event) => {
      const starts = new Date(event.starts_at).getTime();
      return event.phase !== "live" && starts - input.now <= SOON_WINDOW_MS;
    }),
    4,
  );

  // 3. FOR YOU — small personalized block from what is left.
  const forYouEvents = take(
    ranked.filter(
      (event) =>
        !input.myEventIds.has(event.id) &&
        ((event.community_id && input.myCommunityIds.has(event.community_id)) ||
          matchesInterest(input.interests, event.name, event.place)),
    ),
    3,
  );

  const rankedCommunities = [...input.communities].sort(
    (a, b) => communityScore(a, input) - communityScore(b, input),
  );

  const forYouCommunities = take(
    rankedCommunities.filter(
      (community) =>
        !input.myCommunityIds.has(community.id) &&
        (community.liveNow > 0 || community.nextEvent) &&
        matchesInterest(input.interests, community.category, community.name, community.description),
    ),
    2,
  );

  // 4. ACTIVE COMMUNITIES — activity only, never a directory of everything.
  const activeCommunities = take(
    rankedCommunities.filter((community) => community.liveNow > 0 || community.nextEvent),
    3,
  );

  // 5. NEARBY / NEW AROUND YOU — fallback content, only real rows.
  const nearbyEvents = take(ranked, 3);
  const nearbyCommunities = take(rankedCommunities, 2);

  const quiet =
    !happeningNow.length &&
    !livePeople.length &&
    !startingSoon.length &&
    !forYouEvents.length &&
    !forYouCommunities.length &&
    !activeCommunities.length &&
    !nearbyEvents.length &&
    !nearbyCommunities.length;

  return {
    happeningNow,
    livePeople,
    startingSoon,
    forYouEvents,
    forYouCommunities,
    activeCommunities,
    nearbyEvents,
    nearbyCommunities,
    quiet,
  };
}

/** Memoized wrapper so the ranked feed is stable between renders. */
export function useDiscoverFeed(input: DiscoverInput): DiscoverFeed {
  return useMemo(
    () => buildDiscoverFeed(input),
    // The tick source (`useNowTick`) re-renders the page, which re-runs this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      input.events,
      input.people,
      input.communities,
      input.interests,
      input.myCommunityIds,
      input.myEventIds,
    ],
  );
}
