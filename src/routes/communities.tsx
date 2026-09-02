/**
 * Overview — the non-map half of discovery.
 *
 * The map answers "what is happening right now around me?". This screen answers
 * "what is worth doing, and with whom?". It has exactly two modes:
 *
 *   FOR ME    — Now (my live status / who is out), My Day (my plans today),
 *               My Communities, For You (city events I can still join).
 *   IN CITY   — Happening Now, Today, Communities, This Week.
 *
 * Ranking is by time-to-action, never alphabetical, and empty sections are
 * omitted rather than rendered as empty database tables. Communities are not
 * map markers, which makes this the single discovery surface for them.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CalendarDays, ChevronRight, Crown, Plus, Radio, Users } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { StatusBadge } from "@/components/ui/status-badge";
import { openCreate } from "@/components/create/create-store";
import { EmptyCityState } from "@/components/city/EmptyCityState";
import { Skeleton } from "@/components/ui/skeleton";
import { CommunityActions } from "@/components/social/CommunityActions";
import { ShareCommunityButton } from "@/components/social/ShareCommunityButton";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { eventState, useAgenda, useNowTick } from "@/lib/agenda";
import { useCity } from "@/lib/city";
import { cityScope, cityScopeLabel } from "@/lib/city-scope";
import { type OverviewCommunity, useMyCommunitiesOverview } from "@/lib/community-live";
import {
  bucketEvents,
  useCityEvents,
  useCityLiveCount,
  type DiscoveryEvent,
} from "@/lib/discovery";
import { useMyLiveStatus } from "@/lib/live-status";
import { useRealtimeCityCommunities } from "@/lib/realtime";

import { formatShareWhen } from "@/lib/share";
import { cn } from "@/lib/utils";
import { useI18n, translate, getLocale, memberCountLabel } from "@/i18n";
import { categoryLabel } from "@/config/liveActivities";

export const Route = createFileRoute("/communities")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "communities.k1") },
      {
        name: "description",
        content: translate(getLocale(), "communities.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "communities.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "communities.k3"),
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OverviewPage,
});

/** One link target for both slugged and legacy communities. */
function CommunityLink({
  community,
  className,
  children,
}: {
  community: { id: string; slug?: string | null };
  className?: string;
  children: React.ReactNode;
}) {
  return community.slug ? (
    <Link to="/c/$slug" params={{ slug: community.slug }} className={className}>
      {children}
    </Link>
  ) : (
    <Link to="/community/$communityId" params={{ communityId: community.id }} className={className}>
      {children}
    </Link>
  );
}

/** Safe teaser row returned by `discover_communities`. */
type DiscoverableCommunity = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  category: string | null;
  city: string | null;
  /** Optional cover, used to make discovery cards image-led. */
  cover_url: string | null;

  member_count: number;
  join_policy: string;
  discoverability: string;
};

function MyCommunityCard({ community }: { community: OverviewCommunity }) {
  const { locale, t } = useI18n();
  const manages = community.relation === "owner" || community.relation === "host";

  return (
    <GlassCard className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <CommunityLink community={community} className="min-w-0 flex-1 text-left">
          <p className="flex items-center gap-1 text-sm font-semibold">
            <span className="truncate">{community.name}</span>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users className="size-3" aria-hidden />
              {community.member_count}
            </span>
            {community.category ? <span>{categoryLabel(community.category)}</span> : null}
            {community.city ? <span>{community.city}</span> : null}
          </p>
        </CommunityLink>
        <div className="flex shrink-0 items-center gap-2">
          {/* Ownership is metadata — activity below is the headline. */}
          {manages ? (
            <span className="flex items-center gap-1 text-[0.65rem] text-muted-foreground">
              <Crown className="size-3" aria-hidden />
              {community.relation === "owner"
                ? translate(getLocale(), "communityActions.k4")
                : translate(getLocale(), "communityMembersSheet.k2")}
            </span>
          ) : community.relation === "pending" ? (
            <span className="text-[0.65rem] text-muted-foreground">
              {translate(getLocale(), "profile.k17")}
            </span>
          ) : null}
          <ShareCommunityButton community={community} withLabel={false} size="icon" />
        </div>
      </div>

      {/* The community list is about the next real-world thing, not admin tools. */}
      {community.next ? (
        <CommunityLink community={community} className="block">
          <p className="text-social flex items-center gap-1.5 text-xs">
            <CalendarClock className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {t("labels.nextUp", { name: community.next.name })} ·{" "}
              {formatShareWhen(community.next.starts_at, locale)}
            </span>
          </p>
        </CommunityLink>
      ) : (
        <p className="text-xs text-muted-foreground">{translate(getLocale(), "communities.k30")}</p>
      )}
    </GlassCard>
  );
}

/** Compact discovery row: name, when, where, how many are going. */
function DiscoveryEventCard({ event, accent }: { event: DiscoveryEvent; accent?: boolean }) {
  const { locale, t } = useI18n();
  return (
    <Link to="/event/$eventId" params={{ eventId: event.id }} className="block">
      <GlassCard
        className={cn(
          "space-y-1.5 transition-colors duration-300",
          accent ? "border-live/40 hover:border-live/60" : "hover:border-social/40",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
            {/* A real cover always wins over a placeholder. */}
            {event.cover_src ? (
              <img
                src={event.cover_src}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-12 shrink-0 rounded-xl object-cover"
              />
            ) : null}
            <span className="truncate">{event.name}</span>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </p>
          {event.phase === "live" ? (
            <StatusBadge tone="live" className="glow-live border-live/60 bg-live/20 shrink-0">
              <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
              {translate(getLocale(), "ui.k10")}
            </StatusBadge>
          ) : event.phase === "soon" ? (
            <StatusBadge tone="live" className="shrink-0">
              {translate(getLocale(), "communities.k6")}
            </StatusBadge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{formatShareWhen(event.starts_at, locale)}</p>
        {[event.place, event.city].filter(Boolean).length ? (
          <p className="text-xs text-muted-foreground">
            {[event.place, event.city].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {event.going ? (
          <p className="text-xs text-muted-foreground">
            {t("communityPage.going", { count: event.going })}
          </p>
        ) : null}
      </GlassCard>
    </Link>
  );
}

/** Content-type axis of city discovery. */
type ContentKind = "all" | "events" | "communities" | "places";

/** Compact "See all" affordance that switches the content filter in place. */
function SeeAllButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-social self-start text-xs font-semibold hover:underline"
    >
      {label}
    </button>
  );
}

function OverviewPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  // One global active city drives this list, exactly like the map — but a
  // suburb and its city are the same discovery world.
  const { city, center } = useCity();
  const scope = cityScope(city?.name);
  const scopeLabel = cityScopeLabel(scope);
  const [tab, setTab] = useState<"me" | "city">(user ? "me" : "city");
  // Content type is a separate axis from scope: "In the city" says whose world,
  // this says what kind of thing the user came to browse.
  const [kind, setKind] = useState<ContentKind>("all");

  // Time-based labels flip on their own; no refresh, no stale t("communities.k6").
  useNowTick();

  const mine = useMyCommunitiesOverview(user?.id);
  const myIds = new Set(
    [...(mine.data?.managing ?? []), ...(mine.data?.joined ?? [])].map((c) => c.id),
  );
  // Only communities with something scheduled surface in Overview.
  const activeMine = [...(mine.data?.managing ?? []), ...(mine.data?.joined ?? [])].filter(
    (c) => c.next,
  );

  const myLive = useMyLiveStatus(user?.id);
  const agenda = useAgenda(user?.id);
  const liveCount = useCityLiveCount(scope, city ? center : undefined);
  const cityEvents = useCityEvents(scope);
  const buckets = bucketEvents(cityEvents.data ?? []);

  // Discovery reads a definer RPC that only ever returns communities marked
  // "visible in city", with safe teaser fields. A link-only community never
  // appears here, whatever its join policy is.
  const communities = useQuery({
    queryKey: ["communities", "public", scope?.canonical ?? null],
    queryFn: async (): Promise<DiscoverableCommunity[]> => {
      const { data, error } = await supabase.rpc("discover_communities", {
        _cities: scope ? scope.aliases : undefined,
        _limit: 30,
      });
      if (error) throw error;
      return (data as unknown as DiscoverableCommunity[]) ?? [];
    },
  });

  // Newly created communities must appear without a manual refresh.
  useRealtimeCityCommunities();

  // Ranking, not an admin directory: communities with something happening now
  // or next come first, everything else keeps the RPC's member-count order.
  // Zero-event communities stay discoverable — they just rank below activity.
  const activeCommunityIds = new Set(
    (cityEvents.data ?? []).map((event) => event.community_id).filter(Boolean) as string[],
  );
  const cityList = (communities.data ?? [])
    .filter((c) => !myIds.has(c.id))
    .sort((a, b) => Number(activeCommunityIds.has(b.id)) - Number(activeCommunityIds.has(a.id)));

  // My plans today, so "For me" leads with what I already committed to.
  const myDay = (agenda.data ?? [])
    .filter((event) => {
      const state = eventState(event);
      if (state === "finished" || state === "cancelled") return false;
      const starts = new Date(event.starts_at);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      return starts.getTime() <= endOfToday.getTime();
    })
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

  // "For you": city events happening soon that I have not joined yet.
  const myEventIds = new Set((agenda.data ?? []).map((event) => event.id));
  const forYou = [...buckets.now, ...buckets.today, ...buckets.week]
    .filter((event) => !myEventIds.has(event.id))
    .slice(0, 5);

  const loading = communities.isLoading || cityEvents.isLoading;

  // Content-type filter: scope (me/city) answers "whose", this answers "what".
  const showEvents = kind === "all" || kind === "events";
  const showCommunities = kind === "all" || kind === "communities";

  // Places reuse the same cache entry as the dedicated Places screen.
  const cityName = city?.name?.trim() || null;
  const places = useQuery({
    queryKey: ["places", "verified", cityName],
    enabled: kind === "places",
    queryFn: async () => {
      let query = supabase
        .from("places")
        .select("id, name, category, address, city, opening_hours, phone, website, photos")
        .eq("status", "approved")
        .limit(30);
      if (cityName) query = query.ilike("city", cityName);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell
      title={t("communities.k7")}
      subtitle={scopeLabel ? t("communities.k8", { scope: scopeLabel }) : t("communities.k9")}
    >
      {/* Two intents, one screen: my own life vs the city. */}
      <div className="glass mt-1 mb-2 grid grid-cols-2 gap-1 rounded-2xl p-1">
        {(
          [
            { id: "me", label: t("communities.k10") },
            { id: "city", label: t("communities.k11") },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "rounded-xl py-2.5 text-sm font-semibold transition-colors",
              tab === item.id ? "chip-selected" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Content-type filters — only in city discovery, where browsing by type
          is the question a new user actually asks. */}
      {tab === "city" ? (
        <div
          className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1"
          role="tablist"
          aria-label={t("communities.contentFilter")}
        >
          {(
            [
              { id: "all", label: t("communities.filterAll") },
              { id: "events", label: t("communities.filterEvents") },
              { id: "communities", label: t("communities.filterCommunities") },
              { id: "places", label: t("communities.filterPlaces") },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={kind === item.id}
              onClick={() => setKind(item.id)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                // Each content type selects in its own colour, so the feed and
                // the filter row speak the same visual language.
                kind === item.id
                  ? item.id === "events"
                    ? "chip-event"
                    : item.id === "communities"
                      ? "chip-violet"
                      : item.id === "places"
                        ? "chip-mint"
                        : "chip-neutral"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}

            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {tab === "me" ? (
        <>
          {/* ---------- Now ---------- */}
          <Section title={t("inviteSheet.k1")}>
            <GlassCard className="space-y-3">
              <p className="text-sm">
                {myLive.data
                  ? t("communities.k13")
                  : liveCount.data
                    ? t("communities.k14", { count: liveCount.data })
                    : t("communities.k15")}
              </p>
            </GlassCard>
          </Section>

          {/* ---------- My day ---------- */}
          {myDay.length ? (
            <Section title={t("communities.k16")} hint={`${myDay.length}`}>
              <div className="grid gap-3">
                {myDay.map((event) => (
                  <Link
                    key={event.id}
                    to="/event/$eventId"
                    params={{ eventId: event.id }}
                    className="block"
                  >
                    <GlassCard className="hover:border-live/40 space-y-1.5 transition-colors">
                      <p className="flex items-center gap-1 text-sm font-semibold">
                        <CalendarDays className="text-live size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{event.name}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[event.place, event.city].filter(Boolean).join(" · ")}
                      </p>
                    </GlassCard>
                  </Link>
                ))}
              </div>
            </Section>
          ) : null}

          {/* Overview stays discovery-only: your communities appear here only when
              they have something happening. The full list lives in Profile. */}
          {activeMine.length ? (
            <Section title={t("communities.k17")} hint={t("communities.k18")}>
              <div className="grid gap-3">
                {activeMine.map((community) => (
                  <MyCommunityCard key={community.id} community={community} />
                ))}
              </div>
            </Section>
          ) : null}

          {/* ---------- For you ---------- */}
          {forYou.length ? (
            <Section title={t("communities.k19")} hint={t("communities.k20")}>
              <div className="grid gap-3">
                {forYou.map((event) => (
                  <DiscoveryEventCard
                    key={event.id}
                    event={event}
                    accent={event.phase === "live"}
                  />
                ))}
              </div>
            </Section>
          ) : null}

          {!mine.data?.managing.length && !mine.data?.joined.length ? (
            <Section title={t("demoMap.k2")}>
              <GlassCard className="space-y-3">
                <p className="text-sm text-muted-foreground">{t("ui.k11")}</p>
                <Button variant="social" className="w-full" onClick={() => setTab("city")}>
                  {t("ui.k12")}
                </Button>
              </GlassCard>
            </Section>
          ) : null}
        </>
      ) : (
        <>
          {/* ---------- Happening now ---------- */}
          {showEvents && buckets.now.length ? (
            <Section title={t("communities.k22")} hint={`${buckets.now.length}`}>
              <div className="grid gap-3">
                {(kind === "all" ? buckets.now.slice(0, 3) : buckets.now).map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} accent />
                ))}
                {kind === "all" && buckets.now.length > 3 ? (
                  <SeeAllButton onClick={() => setKind("events")} label={t("communities.seeAll")} />
                ) : null}
              </div>
            </Section>
          ) : null}

          {/* ---------- Today ---------- */}
          {showEvents && buckets.today.length ? (
            <Section
              title={
                scopeLabel ? t("communities.eventsIn", { city: scopeLabel }) : t("communities.k23")
              }
              hint={t("communities.k23")}
            >
              <div className="grid gap-3">
                {(kind === "all" ? buckets.today.slice(0, 3) : buckets.today).map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} />
                ))}
                {kind === "all" && buckets.today.length > 3 ? (
                  <SeeAllButton onClick={() => setKind("events")} label={t("communities.seeAll")} />
                ) : null}
              </div>
            </Section>
          ) : null}

          {/* ---------- Communities ---------- */}
          {showCommunities ? (
            <Section
              title={
                scopeLabel
                  ? t("communities.communitiesIn", { city: scope?.canonical ?? scopeLabel })
                  : t("communities.communitiesHere")
              }
              hint={communities.isLoading ? t("communities.k26") : undefined}
            >
              <div className="grid gap-3">
                {(kind === "all" ? cityList.slice(0, 3) : cityList).map((community) => (
                  <GlassCard key={community.id} className="space-y-2">
                    {/* Image-led: the cover (or a violet community tile) is what
                        makes a community feel like a place, not a table row. */}
                    <div className="flex items-start gap-3">
                      <CommunityLink community={community} className="flex min-w-0 flex-1 gap-3 text-left">
                        <span className="bg-violet/15 grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl">
                          {community.cover_url ? (
                            <img
                              src={community.cover_url}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="size-full object-cover"
                            />
                          ) : (
                            <Users className="text-violet size-5" aria-hidden />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1 text-sm font-semibold">
                            <span className="truncate">{community.name}</span>
                            <ChevronRight
                              className="size-3.5 shrink-0 text-muted-foreground"
                              aria-hidden
                            />
                          </span>
                          <span className="mt-0.5 block text-[0.65rem] font-semibold text-muted-foreground">
                            {[
                              categoryLabel(community.category),
                              memberCountLabel(community.member_count, locale),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {community.description ? (
                            <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                              {community.description}
                            </span>
                          ) : null}
                        </span>
                      </CommunityLink>
                      {/* Actions stay a right-hand column: the card is about the
                          community, not about a full-width button. */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        <div className="w-[5.5rem]">
                          <CommunityActions
                            communityId={community.id}
                            compact
                            teaser={{
                              member_count: community.member_count,
                              category: community.category,
                              description: community.description,
                              join_policy: community.join_policy,
                              discoverability: community.discoverability,
                            }}
                          />
                        </div>
                        <ShareCommunityButton
                          community={community}
                          withLabel={false}
                          size="icon"
                          className="size-9 rounded-xl"
                        />
                      </div>

                    </div>

                  </GlassCard>
                ))}

                {kind === "all" && cityList.length > 3 ? (
                  <SeeAllButton
                    onClick={() => setKind("communities")}
                    label={t("communities.seeAll")}
                  />
                ) : null}

                {communities.isLoading
                  ? Array.from({ length: 3 }).map((_, index) => (
                      <Skeleton key={index} className="h-28 w-full rounded-3xl" />
                    ))
                  : null}

                {/* A city can be busy with events and still have no communities —
                    say exactly that instead of implying the city is empty. */}
                {!communities.isLoading && cityList.length === 0 ? (
                  <GlassCard className="space-y-3 text-center">
                    <p className="text-sm font-semibold">
                      {t("communities.emptyCommunitiesTitle")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("communities.emptyCommunitiesBody")}
                    </p>
                    <Button
                      variant="social"
                      className="w-full"
                      onClick={() => openCreate("community")}
                    >
                      <Plus className="size-4" aria-hidden />
                      {t("communities.createCommunity")}
                    </Button>
                  </GlassCard>
                ) : null}
              </div>
            </Section>
          ) : null}

          {/* ---------- This week ---------- */}
          {showEvents && buckets.week.length ? (
            <Section title={t("communities.k28")}>
              <div className="grid gap-3">
                {(kind === "all" ? buckets.week.slice(0, 3) : buckets.week).map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} />
                ))}
                {kind === "all" && buckets.week.length > 3 ? (
                  <SeeAllButton onClick={() => setKind("events")} label={t("communities.seeAll")} />
                ) : null}
              </div>
            </Section>
          ) : null}

          {showEvents && kind === "events" && !cityEvents.isLoading && !cityEvents.data?.length ? (
            <GlassCard className="text-center text-sm text-muted-foreground">
              {t("communities.emptyEvents")}
            </GlassCard>
          ) : null}

          {/* ---------- Places ---------- */}
          {kind === "places" ? (
            <Section
              title={
                scopeLabel
                  ? t("communities.placesIn", { city: scope?.canonical ?? scopeLabel })
                  : t("communities.placesHere")
              }
            >
              <div className="grid gap-3">
                {places.isLoading
                  ? Array.from({ length: 3 }).map((_, index) => (
                      <Skeleton key={index} className="h-20 w-full rounded-3xl" />
                    ))
                  : (places.data ?? []).map((place) => (
                      <GlassCard key={place.id} className="space-y-1">
                        <p className="truncate text-sm font-semibold">{place.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[categoryLabel(place.category), place.address, place.city]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </GlassCard>
                    ))}
                {!places.isLoading && !(places.data ?? []).length ? (
                  <GlassCard className="text-center text-sm text-muted-foreground">
                    {t("communities.emptyPlaces")}
                  </GlassCard>
                ) : null}
              </div>
            </Section>
          ) : null}

          {kind === "all" && !loading && !cityEvents.data?.length && !cityList.length ? (
            <EmptyCityState cityName={scope?.canonical} />
          ) : null}
        </>
      )}
    </AppShell>
  );
}
