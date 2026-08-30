/**
 * My Communities — the complete personal collection.
 *
 * `/communities` stays city DISCOVERY; this route is the honest inventory of
 * what the signed-in user owns, hosts, moderates, joined, or is waiting on. It
 * reads the one canonical personal source, so it can never disagree with the
 * Profile preview it backs.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Users } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { categoryLabel } from "@/config/liveActivities";
import { useAuth } from "@/hooks/useAuth";
import { getLocale, translate, useI18n } from "@/i18n";
import { useMyCommunityCollection, type MyCommunityRelation } from "@/lib/my-communities";
import { useRealtimeMyMemberships } from "@/lib/realtime";

export const Route = createFileRoute("/_authenticated/my-communities")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "myCommunities.title") },
      { name: "description", content: translate(getLocale(), "myCommunities.description") },
      { property: "og:title", content: translate(getLocale(), "myCommunities.title") },
      { property: "og:description", content: translate(getLocale(), "myCommunities.description") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MyCommunitiesPage,
});

export function relationLabel(relation: MyCommunityRelation, t: (key: string) => string) {
  switch (relation) {
    case "pending":
      return t("profile.k17");
    case "owner":
      return t("communityActions.k4");
    case "host":
      return t("communityMembersSheet.k4");
    case "admin":
      return t("communityMembersSheet.k3");
    default:
      return t("communityActions.k11");
  }
}

function MyCommunitiesPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const communities = useMyCommunityCollection(user?.id);
  useRealtimeMyMemberships(user?.id);

  return (
    <AppShell title={t("myCommunities.title")}>
      <Section title={t("myCommunities.title")}>
        {communities.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 rounded-2xl" />
            <Skeleton className="h-16 rounded-2xl" />
            <Skeleton className="h-16 rounded-2xl" />
          </div>
        ) : !communities.data?.length ? (
          <EmptyState
            title={t("profile.k14")}
            description={t("profile.k15")}
            action={
              <Button variant="glass" asChild>
                <Link to="/communities">{t("profile.k24")}</Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {communities.data.map((row) => (
              <GlassCard key={row.id} className="flex items-center justify-between gap-3">
                {row.slug ? (
                  <Link to="/c/$slug" params={{ slug: row.slug }} className="min-w-0 flex-1">
                    <CommunityLine name={row.name} category={row.category} count={row.member_count} />
                  </Link>
                ) : (
                  <Link
                    to="/community/$communityId"
                    params={{ communityId: row.id }}
                    className="min-w-0 flex-1"
                  >
                    <CommunityLine name={row.name} category={row.category} count={row.member_count} />
                  </Link>
                )}
                <span className="glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground">
                  {relationLabel(row.relation, t)}
                </span>
              </GlassCard>
            ))}
          </div>
        )}
      </Section>
    </AppShell>
  );
}

function CommunityLine({
  name,
  category,
  count,
}: {
  name: string;
  category: string | null;
  count: number;
}) {
  const { t } = useI18n();
  return (
    <>
      <p className="flex items-center gap-1 text-sm font-semibold">
        <Users className="text-social size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{name}</span>
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      </p>
      <p className="truncate text-xs text-muted-foreground">
        {categoryLabel(category) || t("createSheet.k6")} ·{" "}
        {t("labels.membersCount", { count })}
      </p>
    </>
  );
}
