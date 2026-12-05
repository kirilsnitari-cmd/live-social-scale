import type { MapMarker } from "@/lib/geo";

export type LayerId = "all" | "now" | "people" | "events" | "communities" | "places" | "courts";
export type EventStatus = "all" | "live" | "soon" | "upcoming";

/** Shared browser-safe layer rules; courts are physical places, not live events. */
export function filterMapMarkers(markers: MapMarker[], layer: LayerId, eventStatus: EventStatus, now: number): MapMarker[] {
  return markers.filter((marker) => {
    if (layer === "people" && marker.kind !== "person") return false;
    if (layer === "places" && marker.kind !== "place") return false;
    if (layer === "courts" && marker.kind !== "court") return false;
    if (layer === "communities" && marker.kind !== "community") return false;
    if (layer === "events" && marker.kind !== "event" && marker.kind !== "external") return false;
    if (layer === "now") {
      if (marker.kind === "person") {
        if (!marker.expiresAt || !(Date.parse(marker.expiresAt) > now)) return false;
      } else if (marker.kind === "event" || marker.kind === "external") {
        if (marker.emphasis !== "live" && marker.emphasis !== "soon") return false;
      } else return false;
    }
    if (layer === "events" && eventStatus !== "all" && (marker.emphasis ?? "upcoming") !== eventStatus) return false;
    return true;
  });
}
