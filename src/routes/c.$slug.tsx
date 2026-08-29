/**
 * Canonical public community page — `/c/<slug>`.
 *
 * The loader runs on the server, so link previews get real Open Graph metadata
 * for open communities. Signed-in users get the interactive `CommunityPage`;
 * visitors get `PublicCommunityView` with a Join CTA that returns here.
 */
import { createFileRoute } from "@tanstack/react-router";

import { CommunityPage } from "@/components/social/CommunityPage";
import { PublicCommunityView } from "@/components/social/PublicCommunityView";
import { useAuth } from "@/hooks/useAuth";
import { getPublicCommunity } from "@/lib/community-share.functions";
import { useCommunity } from "@/lib/participation";
import { PUBLIC_SITE_URL, SITE_OG_IMAGE, communityShareCardUrl } from "@/lib/share";
import { useI18n, translate, getLocale } from "@/i18n";

export const Route = createFileRoute("/c/$slug")({
  loader: async ({ params }) => {
    const community = await getPublicCommunity({ data: { key: params.slug } });
    return { community };
  },
  head: ({ params, loaderData }) => {
    const url = `${PUBLIC_SITE_URL}/c/${encodeURIComponent(params.slug)}`;
    const community = loaderData?.community ?? null;

    if (!community) {
      return {
        meta: [
          { title: translate(getLocale(), "cSlug.k1") },
          {
            name: "description",
            content: translate(getLocale(), "cSlug.k2"),
          },
          { name: "robots", content: "noindex" },
          { property: "og:title", content: "LiveSocial" },
          { property: "og:type", content: "website" },
          { property: "og:url", content: url },
          { property: "og:image", content: SITE_OG_IMAGE },
          { name: "twitter:card", content: "summary_large_image" },
          { name: "twitter:image", content: SITE_OG_IMAGE },
        ],
        links: [{ rel: "canonical", href: url }],
      };
    }

    const title = `${community.name} — LiveSocial`;
    const description = [
      community.category,
      community.city,
      `${community.member_count} ${translate(getLocale(), "common.members")}`,
    ]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 158);
    // Never the raw cover: always the branded card, which crops the cover inside.
    const image = communityShareCardUrl(params.slug, true);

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
        { property: "og:image", content: image },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:image", content: image },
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
  component: CommunitySlugRoute,
});

function CommunitySlugRoute() {
  const { t } = useI18n();
  const { slug } = Route.useParams();
  const { community } = Route.useLoaderData();
  const { session, loading, user } = useAuth();
  // Closed/hidden communities arrive as a safe teaser. Members and owners can
  // still read the real row through RLS, so they get the full page.
  const membership = useCommunity(community?.teaser ? community.id : null, user?.id);

  if (loading && community) return null;
  if (community && session && !community.teaser) return <CommunityPage community={community} />;
  if (community?.teaser && session) {
    if (membership.isLoading) return null;
    if (membership.data && (membership.data.isOwner || membership.data.mine === "member")) {
      return <CommunityPage community={community} />;
    }
  }
  return <PublicCommunityView community={community} returnTo={`/c/${encodeURIComponent(slug)}`} />;
}
