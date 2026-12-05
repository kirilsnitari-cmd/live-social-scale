import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { BottomNav } from "@/components/layout/BottomNav";
import { LiveMap } from "@/components/map/LiveMap";
import { InstallBanner } from "@/components/settings/InstallApp";
import { hasSeenWelcome } from "@/lib/first-visit";
import { PUBLIC_SITE_URL, universalOgImageMeta } from "@/lib/share";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { live?: string; community?: string; cname?: string; ref?: string; layer?: string } => {
    const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);
    const out: { live?: string; community?: string; cname?: string; ref?: string; layer?: string } =
      {};
    // Discover's "See all" switches the Map layer instead of opening a second
    // directory, so the layer travels in the URL.
    if (str(search.layer)) out.layer = search.layer as string;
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
    const title = live ? "Live now on LiveSocial" : "Events in Limassol & Cyprus — LiveSocial";
    const description = live
      ? "Someone is live nearby right now — real people, real place, real time."
      : "Discover events, communities and real-life activities happening today in Limassol and across Cyprus.";
    const url = live ? `${PUBLIC_SITE_URL}/?live=${live}` : `${PUBLIC_SITE_URL}/`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:site_name", content: "LiveSocial" },
        { property: "og:type", content: "website" },
        { property: "og:locale", content: "en_US" },
        { property: "og:url", content: url },
        ...universalOgImageMeta(),
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },

  component: MapHome,
});

function MapHome() {
  // `community` switches the single map component into Community mode.
  const { live, community, cname, layer, ref } = Route.useSearch();
  const navigate = useNavigate();

  // First-visit cover: a brand-new visitor lands on the existing Welcome page.
  // Any intentful deep link (live pin, community, referral) opens directly.
  const deepLink = Boolean(live || community || ref);
  useEffect(() => {
    if (deepLink || hasSeenWelcome()) return;
    void navigate({ to: "/welcome", replace: true });
  }, [deepLink, navigate]);

  const validLayers = ["all", "now", "people", "events", "communities", "places", "courts"] as const;
  const initialLayer = validLayers.includes(layer as (typeof validLayers)[number])
    ? (layer as (typeof validLayers)[number])
    : "all";
  return (
    <div className="relative mx-auto w-full max-w-lg">
      <LiveMap
        focusId={live ?? null}
        communityId={community ?? null}
        communityName={cname ?? null}
        initialLayer={initialLayer}
      />
      <BottomNav />
      <InstallBanner />
      <SimulatorPanel />
    </div>
  );
}
