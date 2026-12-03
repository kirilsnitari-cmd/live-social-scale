import { lazy, Suspense, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";

import { MarkerSheet } from "@/components/map/MarkerSheet";
import { useCity } from "@/lib/city";
import type { MapMarker } from "@/lib/geo";
import { useCourtMarkers } from "@/lib/court-markers";

const MapCanvas = lazy(() => import("@/components/map/MapCanvas"));

export function LiveMap({
  focusId,
}: {
  focusId?: string | null;
  initialLayer?: string;
  communityId?: string | null;
  communityName?: string | null;
}) {
  const { city, center, zoom } = useCity();
  const [selected, setSelected] = useState<MapMarker | null>(null);
  const courtMarkersQuery = useCourtMarkers(city?.name);
  const courtMarkers = courtMarkersQuery.data ?? [];

  return (
    <div className="map-night relative h-[100dvh] w-full overflow-hidden bg-night-indigo">
      <ClientOnly fallback={null}>
        <Suspense fallback={null}>
          <MapCanvas
            markers={courtMarkers}
            focusId={focusId ?? null}
            selectedId={selected?.id ?? null}
            onSelect={setSelected}
            initialCenter={center}
            initialZoom={zoom ?? 12}
          />
        </Suspense>
      </ClientOnly>
      <MarkerSheet
        marker={selected}
        origin={center}
        onOpenChange={(open) => !open && setSelected(null)}
      />
    </div>
  );
}
