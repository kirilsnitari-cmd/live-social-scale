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
import {
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Crown,
  Plus,
  Radio,
  Users,
} from "lucide-react";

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
import { cityOrFilter, cityScope, cityScopeLabel } from "@/lib/city-scope";
import { type OverviewCommunity, useMyCommunitiesOverview } from "@/lib/community-live";
import { bucketEvents, useCityEvents, useCityLiveCount, type DiscoveryEvent } from "@/lib/discovery";
import { useMyLiveStatus } from "@/lib/live-status";
import { formatShareWhen } from "@/lib/share";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";

export const Route = createFileRoute("/communities")({
  head: () => ({
    meta: [
      { title: "Обзор: что происходит рядом — Live Social" },
      {
        name: "description",
        content:
          "Обзор Live Social: живые намерения сейчас, события сегодня и на этой неделе, ваши сообщества и открытые группы города.",
      },
      { property: "og:title", content: "Обзор: что происходит рядом — Live Social" },
      {
        property: "og:description",
        content: "Что происходит сейчас, что запланировано и в какие сообщества стоит вступить.",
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
    <Link
      to="/community/$communityId"
      params={{ communityId: community.id }}
      className={className}
    >
      {children}
    </Link>
  );
}

function MyCommunityCard({ community }: { community: OverviewCommunity }) {
  const { locale } = useI18n();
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
            {community.category ? <span>{community.category}</span> : null}
            {community.city ? <span>{community.city}</span> : null}
          </p>
        </CommunityLink>
        <div className="flex shrink-0 items-center gap-2">
          {manages ? (
            <StatusBadge tone="warning">
              <Crown className="size-3" aria-hidden />
              {community.relation === "owner" ? "Владелец" : "Организатор"}
            </StatusBadge>
          ) : community.relation === "pending" ? (
            <StatusBadge>Заявка</StatusBadge>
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
              Дальше: {community.next.name} · {formatShareWhen(community.next.starts_at, locale)}
            </span>
          </p>
        </CommunityLink>
      ) : manages ? (
        <Button
          variant="glass"
          size="sm"
          className="w-full"
          onClick={() => openCreate("event", { communityId: community.id })}
        >
          <Plus className="size-4" aria-hidden />
          Запланировать событие
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">Пока без событий в расписании</p>
      )}
    </GlassCard>
  );
}

/** Compact discovery row: name, when, where, how many are going. */
function DiscoveryEventCard({ event, accent }: { event: DiscoveryEvent; accent?: boolean }) {
  const { locale } = useI18n();
  return (
    <Link to="/event/$eventId" params={{ eventId: event.id }} className="block">
      <GlassCard
        className={cn(
          "space-y-1.5 transition-colors duration-300",
          accent ? "border-live/40 hover:border-live/60" : "hover:border-social/40",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1 text-sm font-semibold">
            <span className="truncate">{event.name}</span>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </p>
          {event.phase === "live" ? (
            <StatusBadge tone="live" className="glow-live border-live/60 bg-live/20 shrink-0">
              <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
              Идёт сейчас
            </StatusBadge>
          ) : event.phase === "soon" ? (
            <StatusBadge tone="live" className="shrink-0">
              Скоро
            </StatusBadge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {formatShareWhen(event.starts_at, locale)}
        </p>
        {[event.place, event.city].filter(Boolean).length ? (
          <p className="text-xs text-muted-foreground">
            {[event.place, event.city].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {event.going ? (
          <StatusBadge tone="social">{event.going} идут</StatusBadge>
        ) : null}
      </GlassCard>
    </Link>
  );
}

function OverviewPage() {
  const { user } = useAuth();
  // One global active city drives this list, exactly like the map — but a
  // suburb and its city are the same discovery world.
  const { city } = useCity();
  const scope = cityScope(city?.name);
  const scopeLabel = cityScopeLabel(scope);
  const [tab, setTab] = useState<"me" | "city">(user ? "me" : "city");

  // Time-based labels flip on their own; no refresh, no stale "Скоро".
  useNowTick();

  const mine = useMyCommunitiesOverview(user?.id);
  const myIds = new Set(
    [...(mine.data?.managing ?? []), ...(mine.data?.joined ?? [])].map((c) => c.id),
  );
  const myLive = useMyLiveStatus(user?.id);
  const agenda = useAgenda(user?.id);
  const liveCount = useCityLiveCount(scope);
  const cityEvents = useCityEvents(scope);
  const buckets = bucketEvents(cityEvents.data ?? []);

  const communities = useQuery({
    queryKey: ["communities", "public", scope?.canonical ?? null],
    queryFn: async () => {
      let query = supabase
        .from("communities")
        .select("id, name, slug, description, category, city, member_count, visibility")
        .eq("visibility", "public")
        .order("member_count", { ascending: false })
        .limit(30);
      const filter = cityOrFilter(scope);
      if (filter) query = query.or(filter);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const cityList = (communities.data ?? []).filter((c) => !myIds.has(c.id));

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

  return (
    <AppShell
      title="Обзор"
      subtitle={scopeLabel ? `Что происходит · ${scopeLabel}` : "Что происходит рядом"}
      action={
        <Button
          variant="glass"
          size="icon"
          aria-label="Создать сообщество"
          onClick={() => openCreate("community")}
        >
          <Plus className="size-4 text-live" />
        </Button>
      }
    >
      {/* Two intents, one screen: my own life vs the city. */}
      <div className="glass mt-1 mb-2 grid grid-cols-2 gap-1 rounded-2xl p-1">
        {(
          [
            { id: "me", label: "Для меня" },
            { id: "city", label: "В городе" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "rounded-xl py-2 text-xs font-semibold transition-colors",
              tab === item.id
                ? "bg-social/20 text-social"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "me" ? (
        <>
          {/* ---------- Now ---------- */}
          <Section title="Сейчас">
            <GlassCard className="space-y-3">
              <p className="text-sm">
                {myLive.data
                  ? "Вы в эфире — вас видно на карте"
                  : liveCount.data
                    ? `${liveCount.data} человек в эфире рядом`
                    : "В эфире пока тихо — вы можете быть первым"}
              </p>
              <div className="flex gap-2">
                <Button variant="glass" className="flex-1" asChild>
                  <Link to="/">
                    <Radio className="size-4" aria-hidden /> На карту
                  </Link>
                </Button>
                {!myLive.data ? (
                  <Button variant="live" className="flex-1" onClick={() => openCreate("live")}>
                    <Radio className="size-4" aria-hidden /> В эфир
                  </Button>
                ) : null}
              </div>
            </GlassCard>
          </Section>

          {/* ---------- My day ---------- */}
          {myDay.length ? (
            <Section title="Мой день" hint={`${myDay.length}`}>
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
                <Button variant="glass" className="w-full" asChild>
                  <Link to="/meetings">Открыть мои встречи</Link>
                </Button>
              </div>
            </Section>
          ) : null}

          {mine.data?.managing.length ? (
            <Section title="Я управляю" hint="Можно публиковать события сообщества">
              <div className="grid gap-3">
                {mine.data.managing.map((community) => (
                  <MyCommunityCard key={community.id} community={community} />
                ))}
              </div>
            </Section>
          ) : null}

          {mine.data?.joined.length ? (
            <Section title="Я участник">
              <div className="grid gap-3">
                {mine.data.joined.map((community) => (
                  <MyCommunityCard key={community.id} community={community} />
                ))}
              </div>
            </Section>
          ) : null}

          {/* ---------- For you ---------- */}
          {forYou.length ? (
            <Section title="Вам может подойти" hint="Открытые события города">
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
            <Section title="Сообщества">
              <GlassCard className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Вы пока не в сообществах. Загляните в раздел «В городе» — там открытые группы,
                  куда можно вступить за пару секунд.
                </p>
                <Button variant="social" className="w-full" onClick={() => setTab("city")}>
                  Смотреть город
                </Button>
              </GlassCard>
            </Section>
          ) : null}
        </>
      ) : (
        <>
          {/* ---------- Happening now ---------- */}
          {buckets.now.length ? (
            <Section title="Происходит сейчас" hint={`${buckets.now.length}`}>
              <div className="grid gap-3">
                {buckets.now.map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} accent />
                ))}
              </div>
            </Section>
          ) : null}

          {/* ---------- Today ---------- */}
          {buckets.today.length ? (
            <Section title="Сегодня">
              <div className="grid gap-3">
                {buckets.today.map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} />
                ))}
              </div>
            </Section>
          ) : null}

          {/* ---------- Communities ---------- */}
          <Section
            title={scopeLabel ? `Сообщества · ${scope?.canonical}` : "Открытые сообщества"}
            hint={communities.isLoading ? "Загрузка…" : undefined}
          >
            <div className="grid gap-3">
              {cityList.map((community) => (
                <GlassCard key={community.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <CommunityLink community={community} className="min-w-0 flex-1 text-left">
                      <p className="flex items-center gap-1 text-sm font-semibold">
                        <span className="truncate">{community.name}</span>
                        <ChevronRight
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {community.description ?? community.category ?? "Сообщество Live Social"}
                      </p>
                    </CommunityLink>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="bg-social/15 text-social rounded-full px-2.5 py-1 text-[0.65rem]">
                        {community.member_count} чел.
                      </span>
                      <ShareCommunityButton community={community} withLabel={false} size="icon" />
                    </div>
                  </div>
                  <CommunityActions communityId={community.id} compact />
                </GlassCard>
              ))}

              {communities.isLoading
                ? Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-28 w-full rounded-3xl" />
                  ))
                : null}

              {!communities.isLoading && cityList.length === 0 ? (
                <EmptyCityState cityName={scope?.canonical} compact />
              ) : null}
            </div>
          </Section>

          {/* ---------- This week ---------- */}
          {buckets.week.length ? (
            <Section title="На этой неделе">
              <div className="grid gap-3">
                {buckets.week.map((event) => (
                  <DiscoveryEventCard key={event.id} event={event} />
                ))}
              </div>
            </Section>
          ) : null}

          {!loading && !cityEvents.data?.length && !cityList.length ? (
            <EmptyCityState cityName={scope?.canonical} />
          ) : null}
        </>
      )}
    </AppShell>
  );
}
