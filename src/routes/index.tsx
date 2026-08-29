import { createFileRoute } from "@tanstack/react-router";

import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { BottomNav } from "@/components/layout/BottomNav";
import { LiveMap } from "@/components/map/LiveMap";
import { InstallBanner } from "@/components/settings/InstallApp";
import { PUBLIC_SITE_URL, homeOgImage, liveShareCardUrl } from "@/lib/share";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { live?: string; community?: string; cname?: string; ref?: string } => {
    const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);
    const out: { live?: string; community?: string; cname?: string; ref?: string } = {};
    if (str(search.live)) out.live = search.live as string;
    if (str(search.community)) out.community = search.community as string;
    if (str(search.cname)) out.cname = search.cname as string;
    // Referral code: attribution only, never affects what the page renders.
    if (str(search.ref)) out.ref = search.ref as string;
    return out;
  },

  // Only the live deep link changes the share preview; everything else keeps
  // the brand card, so `?ref=` links preview identically to the root URL.
  loaderDeps: ({ search }) => ({ live: search.live }),
  loader: ({ deps }) => ({ live: deps.live && UUID.test(deps.live) ? deps.live : null }),

  head: ({ loaderData }) => {
    // Crawler-facing metadata is deliberately English and locale-independent:
    // the public preview must never depend on a visitor's browser language.
    const live = loaderData?.live ?? null;
    const ogImage = live ? liveShareCardUrl(live, true) : homeOgImage("en");
    const title = live
      ? "Live now on LiveSocial"
      : "LiveSocial — Map of Real-Life Intentions";
    const description = live
      ? "Someone is live nearby right now — real people, real place, real time."
      : "People, events and communities nearby — happening now.";
    const url = live ? `${PUBLIC_SITE_URL}/?live=${live}` : `${PUBLIC_SITE_URL}/`;
    // Some crawlers (Telegram, WhatsApp) need the explicit secure_url/type pair
    // to fetch and cache the card, so every image tag is emitted server-side.
    const imageType = ogImage.endsWith(".jpg") || ogImage.endsWith(".jpeg")
      ? "image/jpeg"
      : "image/png";
    return {
      meta: [
        { title },
        {
          name: "description",
          content: description,
        },
        { property: "og:title", content: title },
        {
          property: "og:description",
          content: description,
        },
        { property: "og:site_name", content: "LiveSocial" },
        { property: "og:type", content: "website" },
        { property: "og:locale", content: "en_US" },
        { property: "og:url", content: url },
        { property: "og:image", content: ogImage },
        { property: "og:image:secure_url", content: ogImage },
        { property: "og:image:type", content: imageType },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:image:alt", content: "LiveSocial — map of real-life intentions" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: ogImage },
        { name: "twitter:image:alt", content: "LiveSocial — map of real-life intentions" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },

  component: MapHome,
});

function MapHome() {
  // `community` switches the single map component into Community mode.
  const { live, community, cname } = Route.useSearch();
  return (
    <div className="relative mx-auto w-full max-w-lg">
      <LiveMap
        focusId={live ?? null}
        communityId={community ?? null}
        communityName={cname ?? null}
      />
      <BottomNav />
      <InstallBanner />
      <SimulatorPanel />
    </div>
  );
}
