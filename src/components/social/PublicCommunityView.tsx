/**
 * Signed-out preview of an open community.
 *
 * Crawlers get metadata from the route `head()`; humans get the real facts of
 * the community plus a single Join CTA that routes through auth and comes
 * straight back here.
 */
import { Link } from "@tanstack/react-router";
import { MapPin, Tag, Users } from "lucide-react";

import { BrandLockup } from "@/components/brand/BrandMark";
import { ShareCommunityButton } from "@/components/social/ShareCommunityButton";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { StatusBadge } from "@/components/ui/status-badge";
import { useI18n } from "@/i18n";
import type { PublicCommunityCard } from "@/lib/community-share.functions";

export function PublicCommunityView({
  community,
  communityId,
}: {
  community: PublicCommunityCard | null;
  communityId: string;
}) {
  const { t } = useI18n();

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16">
      <header className="mb-4 flex items-center justify-between gap-3">
        <Link to="/" aria-label="Live Social">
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
          <h1 className="text-xl font-semibold">{community.name}</h1>

          <div className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <Users className="text-social size-4" aria-hidden />
              {t("communityPage.members", { count: community.member_count })}
            </span>
            {community.category ? (
              <span className="flex items-center gap-2">
                <Tag className="text-social size-4" aria-hidden />
                {community.category}
              </span>
            ) : null}
            {community.city ? (
              <span className="flex items-center gap-2">
                <MapPin className="text-social size-4" aria-hidden />
                {community.city}
              </span>
            ) : null}
          </div>

          {community.owner_name ? (
            <div className="mt-3">
              <StatusBadge>
                {t("communityPage.owner", { name: community.owner_name })}
              </StatusBadge>
            </div>
          ) : null}

          {community.description ? (
            <Section title={t("communityPage.about")}>
              <GlassCard>
                <p className="text-sm text-muted-foreground">{community.description}</p>
              </GlassCard>
            </Section>
          ) : null}

          <Section title={t("communityPage.joinTitle")}>
            <GlassCard className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("communityPage.joinBody")}</p>
              <Button variant="live" className="w-full" asChild>
                <Link to="/auth" search={{ redirect: `/community/${communityId}` }}>
                  {t("communityPage.joinCta")}
                </Link>
              </Button>
              <ShareCommunityButton community={community} className="w-full" />
            </GlassCard>
          </Section>
        </>
      )}
    </div>
  );
}
