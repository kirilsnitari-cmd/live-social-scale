import { createFileRoute } from "@tanstack/react-router";

import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { BottomNav } from "@/components/layout/BottomNav";
import { LiveMap } from "@/components/map/LiveMap";
import { InstallBanner } from "@/components/settings/InstallApp";
import { PUBLIC_SITE_URL, universalOgImageMeta } from "@/lib/share";

/**
 * Canonical share entry for generic "Share LiveSocial" / invite links.
 *
 * It is not a separate product page: a human sees the normal app entry (the
 * live map, same as `/`), and no HTTP redirect happens, so crawlers always read
 * this route's own server-rendered Open Graph tags. `?ref=` is captured by the
 * single existing referral logic in `__root.tsx` — there is no second system.
 */
export const Route = createFileRoute("/join")({
  validateSearch: (search: Record<string, unknown>): { ref?: string } => {
    const ref = typeof search.ref === "string" && search.ref ? search.ref : undefined;
    return ref ? { ref } : {};
  },

  head: () => {
    // Locale-independent, English crawler metadata — identical for every visitor
    // and never influenced by the referral code.
    const title = "LiveSocial — Map of Real-Life Intentions";
    const description = "People, events and communities nearby — happening now.";
    const url = `${PUBLIC_SITE_URL}/join`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:site_name", content: "LiveSocial" },
        { property: "og:type", content: "website" },
        { property: "og:locale", content: "en_US" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        ...universalOgImageMeta(),
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },

  component: JoinEntry,
});

function JoinEntry() {
  return (
    <div className="relative mx-auto w-full max-w-lg">
      <LiveMap focusId={null} communityId={null} communityName={null} />
      <BottomNav />
      <InstallBanner />
      <SimulatorPanel />
    </div>
  );
}
