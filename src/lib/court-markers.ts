import { useQuery } from "@tanstack/react-query";
import { fetchCourts } from "@/lib/courts";
import type { MapMarker } from "@/lib/geo";

/** Load active courts and turn them into map markers. */
export function useCourtMarkers(cityName?: string | null) {
  return useQuery({
    queryKey: ["courts", "markers", cityName ?? "all"],
    queryFn: () => fetchCourts(cityName),
    staleTime: 5 * 60_000,
    select: (courts): MapMarker[] =>
      courts
        .filter((c) => c.lat != null && c.lng != null)
        .map((c) => ({
          id: `court-${c.id}`,
          kind: "court" as const,
          title: c.name,
          activity: c.sport === "padel" ? "Падел" : "Теннис",
          intention: c.address ?? c.city ?? "",
          accent: "social" as const,
          lat: c.lat as number,
          lng: c.lng as number,
        })),
  });
}
