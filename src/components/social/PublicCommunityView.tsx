/**
 * Signed-out preview of an open community.
 *
 * Crawlers get metadata from the route `head()`; humans get the real facts of
 * the community plus a single Join CTA that routes through auth and comes
 * straight back here.
 */
import { Link } from "@tanstack/react-router";
import { Lock, MapPin, Tag, Users } from "lucide-react";

import { BrandLockup } from "@/components/brand/BrandMark";
import { ShareCommunityButton } from "@/components/social/ShareCommunityButton";
import { CommunitySchedule } from "@/components/social/CommunitySchedule";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, memberCountLabel } from "@/i18n";
import { useCommunity, useJoinCommunity } from "@/lib/participation";
import { useRealtimeCommunity } from "@/lib/realtime";
import type { PublicCommunityCard } from "@/lib/community-share.functions";
import { categoryLabel } from "@/config/liveActivities";
import { communityAccess, type JoinPolicy } from "@/lib/community-visibility";

export function PublicCommunityView({
  community,
  returnTo,
}: {
  community: PublicCommunityCard | null;
  /** Where the Join CTA returns after auth — the canonical URL of this page. */
  returnTo: string;
}) {
  const { t, locale } = useI18n();
  const isTeaser = Boolean(community?.teaser);
  const access = communityAccess(community ?? {});
  const { session } = useAuth();
  // A signed-in visitor waiting for approval must flip to the member view the
  // moment the owner approves them. Signed-out visitors open no socket, and the
  // interactive CommunityPage owns this channel once it renders instead.
  useRealtimeCommunity(session && community ? community.id : null);

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16">
      <header className="mb-4 flex items-center justify-between gap-3">
        <Link to="/" aria-label="LiveSocial">
          <BrandLockup />
        </Link>
        {community ? <ShareCommunityButton community={community} withLabel={false} /> : null}
      </header>

      {!community ? (
        <GlassCard className="space-y-4">
          <h1 className="text-lg font-semibold">{t("communityPage.unavailableTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("communityPage.unavailableBody")}</p>
          <Button variant="live" className="w-full" asChild>
            <Link to="/communities">{t("communityPage.browse")}</Link>
          </Button>
        </GlassCard>
      ) : (
        <>
          {community.cover_src ? (
            <img
              src={community.cover_src}
              alt={community.name}
              loading="lazy"
              decoding="async"
              className="mb-4 h-44 w-full rounded-3xl object-cover"
            />
          ) : null}

          <h1 className="text-xl font-semibold">{community.name}</h1>

          {isTeaser ? (
            <div className="mt-2">
              <StatusBadge>
                <Lock className="size-3.5" aria-hidden /> {t("communityPage.closedLabel")}
              </StatusBadge>
            </div>
          ) : null}

          <div className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <Users className="text-social size-4" aria-hidden />
              {memberCountLabel(community.member_count, locale)}
            </span>
            {community.category ? (
              <span className="flex items-center gap-2">
                <Tag className="text-social size-4" aria-hidden />
                {categoryLabel(community.category)}
              </span>
            ) : null}
            {community.city ? (
              <span className="flex items-center gap-2">
                <MapPin className="text-social size-4" aria-hidden />
                {community.city}
              </span>
            ) : null}
            {community.live_now > 0 ? (
              <span className="text-live flex items-center gap-2">
                <span className="bg-live size-2 animate-pulse rounded-full" aria-hidden />
                {t("communityPage.liveNow", { count: community.live_now })}
              </span>
            ) : null}
          </div>

          {community.owner_name ? (
            <div className="mt-3">
              <StatusBadge>{t("communityPage.owner", { name: community.owner_name })}</StatusBadge>
            </div>
          ) : null}

          {community.description ? (
            <Section title={t("communityPage.about")}>
              <GlassCard>
                <p className="text-sm text-muted-foreground">{community.description}</p>
              </GlassCard>
            </Section>
          ) : null}

          {!isTeaser ? (
            <Section title={t("schedule.title")}>
              <CommunitySchedule community={community} />
            </Section>
          ) : null}
          <Section
            title={isTeaser ? t("communityPage.requestTitle") : t("communityPage.joinTitle")}
          >
            <GlassCard className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {isTeaser ? t("communityPage.requestBody") : t("communityPage.joinBody")}
              </p>
              <AccessCta
                communityId={community.id}
                joinPolicy={access.joinPolicy}
                returnTo={returnTo}
              />
              <ShareCommunityButton community={community} className="w-full" />
            </GlassCard>
          </Section>
        </>
      )}
    </div>
  );
}

/**
 * One relationship CTA: sign in for visitors, request access (or join) for
 * signed-in outsiders, and a quiet "request sent" state afterwards.
 */
function AccessCta({
  communityId,
  joinPolicy,
  returnTo,
}: {
  communityId: string;
  joinPolicy: JoinPolicy;
  returnTo: string;
}) {
  const { t } = useI18n();
  const { session, user } = useAuth();
  const membership = useCommunity(session ? communityId : null, user?.id);
  const join = useJoinCommunity(communityId, user?.id);

  const label = joinPolicy === "approval_required" ? t("access.ctaRequest") : t("access.ctaJoin");

  // Invite-only: no self-join path exists, so no button that would fail.
  if (joinPolicy === "invite_only") {
    return (
      <Button variant="glass" className="w-full" disabled>
        <Lock className="size-4" aria-hidden />
        {t("access.ctaInviteRequired")}
      </Button>
    );
  }

  if (!session) {
    return (
      <Button variant="live" className="w-full" asChild>
        <Link to="/auth" search={{ redirect: returnTo }}>
          {label}
        </Link>
      </Button>
    );
  }

  if (membership.data?.mine === "pending" || join.isSuccess) {
    return (
      <Button variant="glass" className="w-full" disabled>
        {t("access.ctaRequested")}
      </Button>
    );
  }

  return (
    <Button
      variant="live"
      className="w-full"
      disabled={join.isPending}
      onClick={() => join.mutate()}
    >
      {label}
    </Button>
  );
}
