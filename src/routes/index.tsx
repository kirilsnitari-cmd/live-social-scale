import { createFileRoute } from "@tanstack/react-router";

import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { BottomNav } from "@/components/layout/BottomNav";
import { LiveMap } from "@/components/map/LiveMap";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    live: typeof search.live === "string" ? search.live : undefined,
  }),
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
  const { live } = Route.useSearch();
  return (
    <div className="relative mx-auto w-full max-w-lg">
      <LiveMap focusId={live ?? null} />
      <BottomNav />
      <SimulatorPanel />
    </div>
  );
}
