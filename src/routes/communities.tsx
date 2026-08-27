/**
 * Overview — the non-map half of discovery.
 *
 * The map answers "what is happening right now around me?". This screen answers
 * "which groups am I part of, and which ones exist in my city?" — so it leads
 * with the user's own communities (what they manage, what they joined) and only
 * then lists the city. Communities are intentionally not map markers, which
 * makes this the single discovery surface for them.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronRight, Crown, Plus, Users } from "lucide-react";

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
import { useCity } from "@/lib/city";
import { cityOrFilter, cityScope, cityScopeLabel } from "@/lib/city-scope";
import { type OverviewCommunity, useMyCommunitiesOverview } from "@/lib/community-live";
import { formatShareWhen } from "@/lib/share";
import { useI18n } from "@/i18n";

export const Route = createFileRoute("/communities")({
  head: () => ({
    meta: [
      { title: "Сообщества и активность — Live Social" },
      {
        name: "description",
        content:
          "Ваши сообщества и открытые группы города в Live Social: расписание, участники и живые намерения рядом.",
      },
      { property: "og:title", content: "Сообщества и активность — Live Social" },
      {
        property: "og:description",
        content: "Находите локальные сообщества по интересам и вступайте в них за пару секунд.",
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

function OverviewPage() {
  const { user } = useAuth();
  // One global active city drives this list, exactly like the map — but a
  // suburb and its city are the same discovery world.
  const { city } = useCity();
  const scope = cityScope(city?.name);
  const scopeLabel = cityScopeLabel(scope);

  const mine = useMyCommunitiesOverview(user?.id);
  const myIds = new Set(
    [...(mine.data?.managing ?? []), ...(mine.data?.joined ?? [])].map((c) => c.id),
  );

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

  return (
    <AppShell
      title="Сообщества"
      subtitle={scopeLabel ? `Локальные группы · ${scopeLabel}` : "Локальные группы по интересам"}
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

      <Section
        title={scopeLabel ? `В городе · ${scope?.canonical}` : "Открытые сообщества"}
        hint={communities.isLoading ? "Загрузка…" : undefined}
      >
        <div className="grid gap-3">
          {cityList.map((community) => (
            <GlassCard key={community.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <CommunityLink community={community} className="min-w-0 flex-1 text-left">
                  <p className="flex items-center gap-1 text-sm font-semibold">
                    <span className="truncate">{community.name}</span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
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
    </AppShell>
  );
}
