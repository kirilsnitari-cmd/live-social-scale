/**
 * Public community page — the destination of every shared community link.
 *
 * The loader runs on the server, so link previews get real Open Graph metadata
 * for open communities. Signed-in users see the full interactive card (join,
 * leave, requests); visitors see the public facts plus a Join CTA that returns
 * here after auth.
 */
import { createFileRoute, Link } from "@tanstack/react-router";

import { BrandLockup } from "@/components/brand/BrandMark";
import { CommunityActions } from "@/components/social/CommunityActions";
import { PublicCommunityView } from "@/components/social/PublicCommunityView";
import { ShareCommunityButton } from "@/components/social/ShareCommunityButton";
import { GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { getPublicCommunity } from "@/lib/community-share.functions";
import { PUBLIC_SITE_URL } from "@/lib/share";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/community/$communityId")({
  loader: async ({ params }) => {
    if (!UUID.test(params.communityId)) return { community: null };
    const community = await getPublicCommunity({
      data: { communityId: params.communityId },
    });
    return { community };
  },
  head: ({ params, loaderData }) => {
    const url = `${PUBLIC_SITE_URL}/community/${params.communityId}`;
    const community = loaderData?.community ?? null;

    if (!community) {
      return {
        meta: [
          { title: "Сообщество — Live Social" },
          {
            name: "description",
            content:
              "Это сообщество закрытое или больше недоступно. Откройте Live Social и найдите локальные сообщества рядом.",
          },
          { name: "robots", content: "noindex" },
          { property: "og:title", content: "Live Social" },
          { property: "og:type", content: "website" },
          { name: "twitter:card", content: "summary_large_image" },
        ],
        links: [{ rel: "canonical", href: url }],
      };
    }

    const title = `${community.name} — Live Social`;
    const description = [community.category, community.city, `${community.member_count} участников`]
      .filter(Boolean)
      .join(" · ")
      .concat(". Вступайте в сообщество в Live Social.")
      .slice(0, 158);

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: community.name,
            description: community.description ?? description,
            url,
            areaServed: community.city ?? undefined,
          }),
        },
      ],
    };
  },
  component: CommunityRoute,
});

function CommunityRoute() {
  const { communityId } = Route.useParams();
  const { community } = Route.useLoaderData();
  const { session, loading } = useAuth();
  const { t } = useI18n();

  if (session) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16">
        <header className="mb-4 flex items-center justify-between gap-3">
          <Link to="/communities" aria-label="Live Social">
            <BrandLockup />
          </Link>
          {community ? <ShareCommunityButton community={community} withLabel={false} /> : null}
        </header>
        <h1 className="text-xl font-semibold">{community?.name ?? t("communityPage.title")}</h1>
        <Link
          to="/communities"
          className="mt-1 inline-block text-xs text-muted-foreground hover:text-foreground"
        >
          ← {t("nav.discover")}
        </Link>

        <Section title={t("communityPage.about")}>
          <GlassCard>
            <CommunityActions communityId={communityId} />
          </GlassCard>
        </Section>
      </div>
    );
  }

  if (loading && !community) return null;
  return <PublicCommunityView community={community} communityId={communityId} />;
}
