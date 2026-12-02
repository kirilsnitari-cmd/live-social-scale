import { useQuery } from "@tanstack/react-query";
import { fetchCourts } from "@/lib/courts";
import type { MapMarker } from "@/lib/geo";

function parseCourtCount(notes: string | null | undefined): number | null {
  if (!notes) return null;
  const match = notes.match(/(\d+)\s*(indoor|outdoor|court|hard|clay)/i);
  if (match) return parseInt(match[1], 10);
  const simple = notes.match(/(\d+)/);
  return simple ? parseInt(simple[1], 10) : null;
}

/** Load active courts and turn them into map markers with booking info. */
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
          phone: c.phone,
          courtCount: parseCourtCount(c.notes),
          surface: c.surface,
          indoor: c.indoor,
          outdoor: c.outdoor,
          notes: c.notes,
        })),
  });
}
