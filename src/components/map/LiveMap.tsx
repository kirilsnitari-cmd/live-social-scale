import { lazy, Suspense, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import type { MapMarker } from "@/lib/geo";
import { useCity } from "@/lib/city";
import { MarkerSheet } from "@/components/map/MarkerSheet";

const MapCanvas = lazy(() => import("@/components/map/MapCanvas"));

type LayerId = "all" | "now" | "people" | "events" | "communities" | "places";

export function LiveMap({
  focusId,
  communityId = null,
  communityName = null,
  initialLayer = "all",
}: {
  focusId?: string | null;
  communityId?: string | null;
  communityName?: string | null;
  initialLayer?: LayerId;
}) {
  const { center, zoom } = useCity();
  const [selected, setSelected] = useState<MapMarker | null>(null);

  return (
    <div className="relative h-screen w-full bg-[#11152E]">
      <ClientOnly fallback={<div className="flex h-full items-center justify-center text-white"><Loader2 className="size-6 animate-spin" /></div>}>
        {() => (
          <Suspense fallback={<div className="flex h-full items-center justify-center text-white"><Loader2 className="size-6 animate-spin" /></div>}>
            <MapCanvas
              markers={[]}
              onSelect={setSelected}
              initialCenter={center}
              initialZoom={zoom ?? 12}
              focusId={focusId}
            />
          </Suspense>
        )}
      </ClientOnly>

      {selected && (
        <MarkerSheet
          marker={selected}
          onOpenChange={(open) => !open && setSelected(null)}
        />
      )}
    </div>
  );
}
