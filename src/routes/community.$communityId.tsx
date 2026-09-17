/**
 * Legacy community URL — `/community/<id>`.
 *
 * Every community link now lives at `/c/<slug>`, so this route resolves the
 * community once and redirects permanently. Rows without a slug (older data)
 * keep rendering here through the same components as the canonical route, so
 * there is only ever one community page implementation.
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

import { CommunityPage } from "@/components/social/CommunityPage";
import { PublicCommunityView } from "@/components/social/PublicCommunityView";
import { useAuth } from "@/hooks/useAuth";
import { getPublicCommunity } from "@/lib/community-share.functions";
import { universalOgImageMeta } from "@/lib/share";
import { useI18n, translate, getLocale } from "@/i18n";

export const Route = createFileRoute("/community/$communityId")({
  loader: async ({ params }) => {
    const community = await getPublicCommunity({ data: { key: params.communityId } });
    if (community?.slug) {
      throw redirect({
        to: "/c/$slug",
        params: { slug: community.slug },
        statusCode: 301,
      });
    }
    return { community };
  },
  head: () => ({
    meta: [
      { title: translate(getLocale(), "cSlug.k1") },
      {
        name: "description",
        content: translate(getLocale(), "communityCommunityid.k2"),
      },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "LiveSocial" },
      { property: "og:type", content: "website" },
      ...universalOgImageMeta(),
    ],
  }),
  component: LegacyCommunityRoute,
});

function LegacyCommunityRoute() {
  const { communityId } = Route.useParams();
  const { community } = Route.useLoaderData();
  const { session, loading } = useAuth();

  if (community && session) return <CommunityPage community={community} />;
  if (loading && community) return null;
  return <PublicCommunityView community={community} returnTo={`/community/${communityId}`} />;
}
