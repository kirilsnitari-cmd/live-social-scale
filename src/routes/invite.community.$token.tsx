/**
 * Secure community invitation landing — `/invite/community/<token>`.
 *
 * This is the only URL that can grant membership. The token is validated
 * server-side on every step: the teaser is produced by a definer RPC that
 * exposes safe facts only (cover, name, category, city, short description,
 * member count) and acceptance is idempotent and always creates an ordinary
 * member. Signed-out visitors are sent through `/auth` with this exact URL as
 * the return target, so the token survives sign-in / sign-up / OAuth.
 */
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Lock, MapPin, Tag, Users } from "lucide-react";
import { toast } from "sonner";

import { BrandLockup } from "@/components/brand/BrandMark";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import { useAcceptInvite, useInvitePeek } from "@/lib/community-invites";
import { useRealtimeCommunity } from "@/lib/realtime";
import { categoryLabel } from "@/config/liveActivities";
import { useI18n, translate, getLocale, memberCountLabel } from "@/i18n";

export const Route = createFileRoute("/invite/community/$token")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "access.inviteTitle") + " — LiveSocial" },
      { name: "description", content: translate(getLocale(), "access.inviteHint") },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "LiveSocial" },
      { property: "og:description", content: translate(getLocale(), "access.inviteHint") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InviteLanding,
});

function InviteLanding() {
  const { t, locale } = useI18n();
  const { token } = Route.useParams();
  const { session, user } = useAuth();
  const navigate = useNavigate();
  const peek = useInvitePeek(token, user?.id);
  const accept = useAcceptInvite(token, user?.id);
  const invite = peek.data;
  const community = invite?.community ?? null;
  // Membership created here must land instantly on every open community surface.
  useRealtimeCommunity(session && community ? community.id : null);

  const open = () => {
    if (!community) return;
    if (community.slug) void navigate({ to: "/c/$slug", params: { slug: community.slug } });
    else void navigate({ to: "/community/$communityId", params: { communityId: community.id } });
  };

  const failure =
    invite && invite.status !== "valid"
      ? invite.status === "missing_community"
        ? t("access.landingMissing")
        : t("access.landingInvalid")
      : null;

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16">
      <header className="mb-4">
        <Link to="/" aria-label="LiveSocial">
          <BrandLockup />
        </Link>
      </header>

      {peek.isLoading ? (
        <GlassCard>
          <p className="text-sm text-muted-foreground">…</p>
        </GlassCard>
      ) : failure || !community ? (
        <GlassCard className="space-y-4">
          <h1 className="text-lg font-semibold">{failure ?? t("access.landingInvalid")}</h1>
          <Button variant="live" className="w-full" asChild>
            <Link to="/communities">{t("communityPage.browse")}</Link>
          </Button>
        </GlassCard>
      ) : (
        <>
          <h1 className="text-xl font-semibold">
            {t("access.landingTitle", { name: community.name })}
          </h1>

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
          </div>

          {community.description ? (
            <p className="mt-3 text-sm text-muted-foreground">{community.description}</p>
          ) : null}

          <GlassCard className="mt-5 space-y-3">
            {!session ? (
              <>
                <StatusBadge>
                  <Lock className="size-3.5" aria-hidden /> {t("access.inviteTitle")}
                </StatusBadge>
                <Button variant="live" className="w-full" asChild>
                  <Link
                    to="/auth"
                    search={{ redirect: `/invite/community/${encodeURIComponent(token)}` }}
                  >
                    {t("access.landingSignIn")}
                  </Link>
                </Button>
              </>
            ) : invite?.mine === "member" ? (
              <>
                <p className="text-sm text-muted-foreground">{t("access.landingAlready")}</p>
                <Button variant="live" className="w-full" onClick={open}>
                  {t("access.landingOpen")}
                </Button>
              </>
            ) : (
              <Button
                variant="live"
                className="w-full"
                disabled={accept.isPending}
                onClick={() =>
                  accept.mutate(undefined, {
                    onSuccess: (result) => {
                      if (result.status !== "accepted") {
                        toast.error(t("access.landingInvalid"));
                        return;
                      }
                      toast.success(t("access.landingAccepted"));
                      open();
                    },
                    onError: () => toast.error(t("access.landingFailed")),
                  })
                }
              >
                {t("access.landingAccept")}
              </Button>
            )}
          </GlassCard>
        </>
      )}
    </div>
  );
}
