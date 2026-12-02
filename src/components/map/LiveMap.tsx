import { lazy, Suspense, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import type { MapMarker } from "@/lib/geo";
import { useCity } from "@/lib/city";
import { MarkerSheet } from "@/components/map/MarkerSheet";

const MapCanvas = lazy(() => import("@/components/map/MapCanvas"));

export function LiveMap() {
  const { center, zoom } = useCity();
  const [selected, setSelected] = useState<MapMarker | null>(null);

  return (
    <div className="relative h-full w-full bg-background">
      <ClientOnly fallback={<div className="flex h-full items-center justify-center"><Loader2 className="size-6 animate-spin" /></div>}>
        {() => (
          <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="size-6 animate-spin" /></div>}>
            <MapCanvas
              markers={[]}
              onSelect={setSelected}
              initialCenter={center}
              initialZoom={zoom ?? 12}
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
