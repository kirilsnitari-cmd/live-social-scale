import { createFileRoute } from "@tanstack/react-router";

import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { BottomNav } from "@/components/layout/BottomNav";
import { LiveMap } from "@/components/map/LiveMap";
import { InstallBanner } from "@/components/settings/InstallApp";
import { PUBLIC_SITE_URL, homeOgImage } from "@/lib/share";
import { useI18n, translate, getLocale } from "@/i18n";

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

  head: () => {
    // Crawler-facing metadata is deliberately English and locale-independent:
    // the public preview must never depend on a visitor's browser language.
    const ogImage = homeOgImage("en");
    const title = "LiveSocial — Map of Real-Life Intentions";
    const description = "People, events and communities nearby — happening now.";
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
        { property: "og:url", content: PUBLIC_SITE_URL + "/" },
        { property: "og:image", content: ogImage },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: PUBLIC_SITE_URL + "/" }],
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
