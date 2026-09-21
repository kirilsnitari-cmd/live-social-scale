/**
 * Discover — "what is worth opening or doing around me right now?".
 *
 * The Map answers WHERE things are; Discover answers WHAT deserves attention.
 * It is a small ranked feed, never a second map, never a directory:
 *
 *   1. Search (people / events / communities / places)
 *   2. Happening now (live events + live intentions)
 *   3. Starting soon (city-discoverable events, soonest first)
 *   4. For you (interests + my communities)
 *   5. Active communities (activity only)
 *   6. New around you (fallback when the city is quiet)
 *   7. Explore more (hands browsing back to the Map / Places)
 *
 * Ranking lives in `@/lib/discover-feed` (ACTIVE NOW > STARTING SOON > NEARBY >
 * INTEREST > MY COMMUNITY > FRESHNESS) together with dedupe, so a section with
 * nothing genuinely useful is simply not rendered. Every source is an existing
 * scoped query: community-only Live/Events never reach this screen and exact
 * Live coordinates are never read.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Compass, MapPin, Plus, Radio, Sparkles } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { EntityRow, EntityThumb, LivePip } from "@/components/ui/entity";
import { DiscoverSearch } from "@/components/discover/DiscoverSearch";
import { openCreate } from "@/components/create/create-store";
import { Skeleton } from "@/components/ui/skeleton";
import { CommunityActions } from "@/components/social/CommunityActions";
import { ExternalEventDrawer } from "@/components/social/ExternalEventDrawer";
import { useAuth } from "@/hooks/useAuth";
import { useAgenda, useNowTick } from "@/lib/agenda";
import { useCity } from "@/lib/city";
import { cityScope, cityScopeLabel } from "@/lib/city-scope";
import { useCityExternalEvents, type ExternalEvent } from "@/lib/external-events";
import { useCityCommunityBrowse, type BrowseCommunity } from "@/lib/community-browse";
import { CommunityLink } from "@/lib/community-link";
import { useMyCommunitiesOverview } from "@/lib/community-live";
import { useDiscoverFeed } from "@/lib/discover-feed";
import {
  useCityEvents,
  useCityLivePeople,
  type DiscoveryEvent,
  type DiscoveryLivePerson,
} from "@/lib/discovery";
import { formatDistance } from "@/lib/geo";
import { useRealtimeCityCommunities, useRealtimeDiscover } from "@/lib/realtime";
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
  component: DiscoverPage,
});

/** Image-led event card: what, when, where, why it matters — one action. */
function DiscoveryEventCard({ event, accent }: { event: DiscoveryEvent; accent?: boolean }) {
  const { locale, t } = useI18n();
  return (
    <Link to="/event/$eventId" params={{ eventId: event.id }} className="block">
      <GlassCard
        className={cn(
          "overflow-hidden p-0 transition-all duration-300 active:scale-[0.99]",
          accent ? "cream-card border-live/40 glow-live" : "hover:border-event-orange/40",
        )}
      >
        <div className="relative h-36 overflow-hidden">
          <EntityThumb src={event.cover_src} kind="event" accent="social" seed={event.name} className="size-full rounded-none" />
          <div className="hero-scrim absolute inset-0" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
            <h3 className="line-clamp-2 text-base font-semibold text-night-foreground">{event.name}</h3>
            {event.phase === "live" ? <LivePip label={translate(getLocale(), "ui.k10")} /> : null}
          </div>
        </div>
        <div className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1 text-xs text-muted-foreground">
            <p className="truncate font-medium text-foreground/80">{formatShareWhen(event.starts_at, locale)}</p>
            <p className="mt-0.5 truncate">{[event.place, event.city].filter(Boolean).join(" · ")}</p>
            {event.going ? <p className="mt-1">{t("communityPage.going", { count: event.going })}</p> : null}
          </div>
          {event.phase === "soon" ? <span className="text-event-orange text-xs font-semibold">{translate(getLocale(), "communities.k6")}</span> : null}
          <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
        </div>
      </GlassCard>
    </Link>
  );
}

/**
 * A person appears only through a CURRENT intention, never as a directory row.
 * Position stays approximate, and the card opens the Map's "now" layer.
 */
function LivePersonCard({ person }: { person: DiscoveryLivePerson }) {
  const { t } = useI18n();
  return (
    <Link to="/" search={{ layer: "now" }} className="block">
      <GlassCard className="border-live/30 hover:border-live/50 p-3 transition-colors">
        <EntityRow
          media={
            <EntityThumb
              src={person.avatar}
              kind="live"
              accent="live"
              seed={person.name ?? person.id}
            />
          }
          title={person.name ?? t("liveMap.k1")}
          badge={<LivePip label={t("communities.liveFor")} />}
          meta={
            <>
              {[categoryLabel(person.category ?? ""), person.intention].filter(Boolean).join(" · ")}
              {person.distanceM != null ? ` · ${formatDistance(person.distanceM)}` : null}
            </>
          }
          right={<MapPin className="size-4 text-muted-foreground" aria-hidden />}
        />
      </GlassCard>
    </Link>
  );
}

/**
 * Imported public city event. Visually secondary to member activity and always
 * labelled, so it never looks like something a LiveSocial member is hosting.
 */
function ExternalEventCard({ event, onOpen }: { event: ExternalEvent; onOpen: () => void }) {
  const { t } = useI18n();
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onOpen}
      aria-label={`${t("external.badge")}: ${event.title}`}
      className="h-auto w-full min-w-0 justify-start whitespace-normal p-0 text-left"
    >
      <GlassCard className="w-full min-w-0 p-2.5 transition-colors hover:border-border">
        <div className="flex min-w-0 items-center gap-2.5">
          <EntityThumb
            src={event.imageUrl}
            kind="event"
            accent="social"
            seed={event.id}
            className="size-14 rounded-xl"
          />
          <span className="min-w-0 flex-1">
            <span className="mb-0.5 block text-[0.62rem] font-medium text-muted-foreground">
              {t("external.badge")}
            </span>
            <span className="line-clamp-2 block break-words text-sm leading-snug font-semibold">
              {event.title}
            </span>
            <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
              {[
                new Date(event.starts_at).toLocaleString(undefined, {
                  day: "numeric",
                  month: "short",
                  ...(event.isAllDay ? {} : { hour: "2-digit", minute: "2-digit" }),
                }),
                event.venueName,
                event.city,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </div>
      </GlassCard>
    </Button>
  );
}

/** Community card — activity first (live now / next up), then who is in it. */
function CommunityCard({ community }: { community: BrowseCommunity }) {
  const { locale, t } = useI18n();
  return (
    <GlassCard className="min-w-0 space-y-2 overflow-hidden p-3">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5">
        <CommunityLink
          community={community}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <EntityThumb
            src={community.cover_src}
            kind="community"
            accent="violet"
            seed={community.name}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{community.name}</span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {[
                categoryLabel(community.category),
                memberCountLabel(community.member_count, locale),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {community.liveNow > 0 ? (
              <span className="text-live mt-0.5 flex min-w-0 items-center gap-1 text-xs font-semibold">
                <Radio className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{t("communities.k14", { count: community.liveNow })}</span>
              </span>
            ) : community.nextEvent ? (
              <span className="text-social mt-0.5 block truncate text-xs">
                {t("labels.nextUp", { name: community.nextEvent.name })} ·{" "}
                {formatShareWhen(community.nextEvent.starts_at, locale)}
              </span>
            ) : null}
          </span>
        </CommunityLink>
        <div className="community-card-actions w-[5.5rem] min-w-0 shrink-0 overflow-hidden">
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
      </div>
    </GlassCard>
  );
}

/** Browsing continues on the Map, which owns the full spatial directory. */
function SeeAllLink({
  layer,
  label,
}: {
  layer: "events" | "communities" | "places" | "now";
  label: string;
}) {
  return (
    <Link
      to="/"
      search={{ layer }}
      className="text-social self-start text-xs font-semibold hover:underline"
    >
      {label}
    </Link>
  );
}

function DiscoverPage() {
  const { t } = useI18n();
  const { user, profile } = useAuth();
  const { city, center } = useCity();
  const scope = cityScope(city?.name);
  const scopeLabel = cityScopeLabel(scope);
  const [query, setQuery] = useState("");
  const [externalOpen, setExternalOpen] = useState<ExternalEvent | null>(null);
  // The preview stays compact, but "See all" must reveal every imported city
  // event. Sending users to the map loses listings without trustworthy pins.
  const [showAllExternal, setShowAllExternal] = useState(false);
  // Time-based labels (Live / Soon) flip on their own, without a refresh.
  useNowTick();

  const cityEvents = useCityEvents(scope);
  // Imported public city events — context around member activity, never above it.
  const externalEvents = useCityExternalEvents(scope);
  const people = useCityLivePeople(scope, city ? center : undefined, Boolean(user));
  const communities = useCityCommunityBrowse(city?.name, true);
  const mine = useMyCommunitiesOverview(user?.id);
  const agenda = useAgenda(user?.id);

  // Existing realtime architecture, narrow subscriptions only.
  useRealtimeDiscover();
  useRealtimeCityCommunities();

  const feed = useDiscoverFeed({
    events: cityEvents.data ?? [],
    people: people.data ?? [],
    communities: communities.data ?? [],
    interests: profile?.interests ?? [],
    myCommunityIds: new Set(
      [...(mine.data?.managing ?? []), ...(mine.data?.joined ?? [])].map((row) => row.id),
    ),
    myEventIds: new Set((agenda.data ?? []).map((event) => event.id)),
  });

  const loading = cityEvents.isLoading || communities.isLoading || people.isLoading;
  const searching = query.trim().length >= 2;
  const nowSectionEmpty = !feed.happeningNow.length && !feed.livePeople.length;
  // "New around you" is a fallback, not filler: only when nothing is live/soon.
  const showFallback = nowSectionEmpty && !feed.startingSoon.length;

  return (
    <AppShell
      title={t("communities.k7")}
      subtitle={scopeLabel ? t("communities.k8", { scope: scopeLabel }) : t("communities.k9")}
    >
      {/* ---------- 1. Search ---------- */}
      <DiscoverSearch
        query={query}
        onQueryChange={setQuery}
        cityName={city?.name}
        center={city ? center : null}
        onExternalOpen={(id) => {
          const event = externalEvents.data?.find((row) => row.id === id) ?? null;
          setExternalOpen(event);
        }}
      />

      {searching ? null : (
        <>
          {/* ---------- 2. Happening now ---------- */}
          {nowSectionEmpty ? null : (
            <Section title={t("communities.happeningTonight")} hint={t("communities.nowSub")}>
              <div className="grid gap-3">
                {feed.happeningNow.map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} accent />
                ))}
                {feed.livePeople.map((person) => (
                  <LivePersonCard key={person.id} person={person} />
                ))}
                {feed.livePeople.length ? (
                  <SeeAllLink layer="now" label={t("communities.openOnMap")} />
                ) : null}
              </div>
            </Section>
          )}

          {/* ---------- 3. Starting soon ---------- */}
          {feed.startingSoon.length ? (
            <Section title={t("communities.nearYou")} hint={t("communities.soonSub")}>
              <div className="grid gap-3">
                {feed.startingSoon.map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} />
                ))}
                <SeeAllLink layer="events" label={t("communities.seeAll")} />
              </div>
            </Section>
          ) : null}

          {feed.livePeople.length ? (
            <Section title={t("communities.peopleYouMayMeet")}>
              <div className="grid gap-3">
                {feed.livePeople.map((person) => <LivePersonCard key={`meet-${person.id}`} person={person} />)}
              </div>
            </Section>
          ) : null}

          {/* ---------- 4. For you ---------- */}
          {feed.forYouEvents.length || feed.forYouCommunities.length ? (
            <Section title={t("communities.forYou")}>
              <div className="grid gap-3">
                {feed.forYouEvents.map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} />
                ))}
                {feed.forYouCommunities.map((community) => (
                  <CommunityCard key={community.id} community={community} />
                ))}
              </div>
            </Section>
          ) : null}

          {/* ---------- 5. Active communities ---------- */}
          {feed.activeCommunities.length ? (
            <Section title={t("communities.activeCommunities")}>
              <div className="grid gap-3">
                {feed.activeCommunities.map((community) => (
                  <CommunityCard key={community.id} community={community} />
                ))}
                <SeeAllLink layer="communities" label={t("communities.findCommunities")} />
              </div>
            </Section>
          ) : null}

          {/* ---------- 6. Public events in the city ---------- */}
          {externalEvents.data?.length ? (
            <div id="public-events" className="scroll-mt-4">
              <Section
                title={t("external.eventsIn", { city: scopeLabel ?? t("city.unknownCity") })}
                hint={t("external.eventCount", { count: externalEvents.data.length })}
              >
                <div className="grid min-w-0 gap-2">
                {(showAllExternal ? externalEvents.data : externalEvents.data.slice(0, 6)).map((event) => (
                  <ExternalEventCard
                    key={event.id}
                    event={event}
                    onOpen={() => setExternalOpen(event)}
                  />
                ))}
                {!showAllExternal && externalEvents.data.length > 6 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllExternal(true)}
                    className="text-social self-start text-xs font-semibold hover:underline"
                  >
                    {t("communities.seeAll")} ({externalEvents.data.length})
                  </button>
                ) : null}
                </div>
              </Section>
            </div>
          ) : null}

          {/* ---------- 7. New around you (fallback only) ---------- */}
          {showFallback && (feed.nearbyEvents.length || feed.nearbyCommunities.length) ? (
            <Section title={t("communities.newAround")}>
              <div className="grid gap-3">
                {feed.nearbyEvents.map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} />
                ))}
                {feed.nearbyCommunities.map((community) => (
                  <CommunityCard key={community.id} community={community} />
                ))}
              </div>
            </Section>
          ) : null}

          {loading ? (
            <div className="mt-4 grid gap-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
          ) : null}

          {/* ---------- 9. Quiet city ---------- */}
          {!loading && feed.quiet ? (
            <GlassCard className="night-panel mt-4 space-y-3 text-center">
              <Sparkles className="mx-auto size-7 text-event-orange" aria-hidden />
              <p className="text-sm font-semibold">{t("communities.quietTitle")}</p>
              <p className="text-xs text-muted-foreground">{t("communities.quietBody")}</p>
              <div className="grid gap-2">
                <Button variant="live" className="w-full" onClick={() => openCreate("live")}>
                  <Radio className="size-4" aria-hidden />
                  {t("communities.goLiveAction")}
                </Button>
                <Button variant="social" className="w-full" onClick={() => openCreate("event")}>
                  <Plus className="size-4" aria-hidden />
                  {t("communities.createEventAction")}
                </Button>
                <Link to="/" search={{ layer: "communities" }} className="block">
                  <Button variant="outline" className="w-full">
                    <Compass className="size-4" aria-hidden />
                    {t("communities.findCommunities")}
                  </Button>
                </Link>
              </div>
            </GlassCard>
          ) : null}

          {/* ---------- 7. Explore more ---------- */}
          {!loading && !feed.quiet ? (
            <Section title={t("communities.exploreMore")}>
              <div className="flex flex-wrap gap-2">
                <SeeAllLink layer="now" label={t("communities.openOnMap")} />
                <SeeAllLink layer="communities" label={t("communities.findCommunities")} />
                <Link
                  to="/places"
                  className="text-social self-start text-xs font-semibold hover:underline"
                >
                  {t("communities.filterPlaces")}
                </Link>
              </div>
            </Section>
          ) : null}
        </>
      )}
      <ExternalEventDrawer
        event={externalOpen}
        onOpenChange={(open) => !open && setExternalOpen(null)}
      />
    </AppShell>
  );
}
