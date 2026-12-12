import { describe, expect, it } from "vitest";
import { filterMapMarkers } from "./map-layers";
import type { MapMarker } from "./geo";

const now = Date.parse("2026-12-03T11:00:00Z");
const marker = (kind: MapMarker["kind"], extra: Partial<MapMarker> = {}): MapMarker => ({
  id: kind, kind, title: kind, activity: "", intention: "", accent: "social", lat: 34.68, lng: 33.04, ...extra,
});
const markers = [marker("court"), marker("place"), marker("person", {expiresAt: "2026-12-03T12:00:00Z"}), marker("event", {emphasis: "live"}), marker("external", {emphasis: "soon"}), marker("community")];

describe("map layers after restoring LiveMap", () => {
  it("retains every source on the all layer, not just courts", () => {
    expect(filterMapMarkers(markers, "all", "all", now).map(m => m.id)).toEqual(["court", "place", "person", "event", "external", "community"]);
  });
  it("keeps venues and courts in distinct discovery layers", () => {
    expect(filterMapMarkers(markers, "places", "all", now).map(m => m.id)).toEqual(["place"]);
    expect(filterMapMarkers(markers, "courts", "all", now).map(m => m.id)).toEqual(["court"]);
  });
  it("includes imported events alongside community events", () => {
    expect(filterMapMarkers(markers, "events", "all", now).map(m => m.id)).toEqual(["event", "external"]);
  });
  it("does not show static venues or expired people in now", () => {
    expect(filterMapMarkers([...markers, marker("person", {id: "expired", expiresAt: "2026-12-03T10:00:00Z"})], "now", "all", now).map(m => m.id)).toEqual(["person", "event", "external"]);
  });
  it("keeps event phase filters independent of source", () => {
    expect(filterMapMarkers(markers, "events", "soon", now).map(m => m.id)).toEqual(["external"]);
  });
});
