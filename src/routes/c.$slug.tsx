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
import { CommunitySchedulePage } from "@/components/social/CommunitySchedulePage";
import { useAuth } from "@/hooks/useAuth";
import { getPublicCommunity } from "@/lib/community-share.functions";
import { useCommunity } from "@/lib/participation";
import { PUBLIC_SITE_URL, universalOgImageMeta } from "@/lib/share";
import { translate, getLocale, memberCountLabel } from "@/i18n";

export const Route = createFileRoute("/c/$slug")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { view?: "schedule"; announcement?: string } => ({
    view: search.view === "schedule" ? "schedule" : undefined,
    announcement:
      typeof search.announcement === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(search.announcement)
        ? search.announcement
        : undefined,
  }),
  loaderDeps: ({ search }) => ({ view: search.view }),
  loader: async ({ params, deps }) => {
    const community = await getPublicCommunity({ data: { key: params.slug } });
    return { community, view: deps.view };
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
          ...universalOgImageMeta(),
        ],
        links: [{ rel: "canonical", href: url }],
      };
    }

    const title =
      loaderData?.view === "schedule"
        ? `${translate(getLocale(), "schedule.shareTitle", { name: community.name })} — LiveSocial`
        : `${community.name} — LiveSocial`;
    const description = [
      community.category,
      community.city,
      memberCountLabel(community.member_count, getLocale()),
    ]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 158);
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        ...universalOgImageMeta(),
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
  component: CommunitySlugRoute,
});

function CommunitySlugRoute() {
  const { slug } = Route.useParams();
  const { view, announcement } = Route.useSearch();
  const { community } = Route.useLoaderData();
  const { session, loading, user } = useAuth();
  // Closed/hidden communities arrive as a safe teaser. Members and owners can
  // still read the real row through RLS, so they get the full page.
  const membership = useCommunity(community?.teaser ? community.id : null, user?.id);

  if (loading && community) return null;
  if (community && !community.teaser && view === "schedule")
    return <CommunitySchedulePage community={community} />;
  if (community && session && !community.teaser)
    return <CommunityPage community={community} focusAnnouncement={announcement} />;
  if (community?.teaser && session) {
    if (membership.isLoading) return null;
    if (membership.data && (membership.data.isOwner || membership.data.mine === "member")) {
      return view === "schedule" ? (
        <CommunitySchedulePage community={community} />
      ) : (
        <CommunityPage community={community} focusAnnouncement={announcement} />
      );
    }
  }
  const query = new URLSearchParams();
  if (view) query.set("view", view);
  if (announcement) query.set("announcement", announcement);
  return (
    <PublicCommunityView
      community={community}
      returnTo={`/c/${encodeURIComponent(slug)}${query.size ? `?${query}` : ""}`}
    />
  );
}
