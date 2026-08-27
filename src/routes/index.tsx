import { createFileRoute } from "@tanstack/react-router";

import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { BottomNav } from "@/components/layout/BottomNav";
import { LiveMap } from "@/components/map/LiveMap";
import { InstallBanner } from "@/components/settings/InstallApp";


export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { live?: string; community?: string; cname?: string } => {
    const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);
    const out: { live?: string; community?: string; cname?: string } = {};
    if (str(search.live)) out.live = search.live as string;
    if (str(search.community)) out.community = search.community as string;
    if (str(search.cname)) out.cname = search.cname as string;
    return out;
  },


  head: () => ({
    meta: [
      { title: "Live Social — карта живых намерений" },
      {
        name: "description",
        content:
          "Живая карта Live Social: люди, сообщества, места и события, которые происходят рядом прямо сейчас.",
      },
      { property: "og:title", content: "Live Social — карта живых намерений" },
      {
        property: "og:description",
        content: "Открывайте людей, сообщества, места и события рядом на живой карте.",
      },
    ],
  }),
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
