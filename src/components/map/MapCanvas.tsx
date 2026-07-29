import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap, Marker as MapLibreMarker, GeolocateControl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { LIMASSOL, type MapMarker } from "@/lib/geo";

/** Dark premium basemap (no account or token required). */
const STYLE_URL = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export type MapApi = {
  locate: () => void;
  flyTo: (lat: number, lng: number, zoom?: number) => void;
};

type Props = {
  markers: MapMarker[];
  onSelect: (marker: MapMarker) => void;
  onReady?: (api: MapApi) => void;
  onUserPosition?: (pos: { lat: number; lng: number }) => void;
  /** Marker that just went live — gets a drop-in animation and a fly-to. */
  focusId?: string | null;
};

const icons: Record<MapMarker["kind"], string> = {
  event: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/></svg>`,
  community: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>`,
  place: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  person: "",
};

function buildElement(marker: MapMarker, isFocus: boolean) {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", marker.title);
  el.className = `ls-marker ls-marker--${marker.kind} ${isFocus ? "ls-marker--new" : ""}`;

  const accent = marker.accent === "live" ? "var(--live)" : "var(--social)";
  el.style.setProperty("--accent", accent);

  if (marker.kind === "person") {
    const initials = marker.title.slice(0, 2).toUpperCase();
    const avatar = marker.image
      ? `<img src="${marker.image}" alt="" />`
      : `<span class="ls-marker__initials">${initials}</span>`;
    el.innerHTML = `<span class="ls-marker__pulse"></span><span class="ls-marker__avatar">${avatar}</span>${
      marker.isMine ? `<span class="ls-marker__you">Вы</span>` : ""
    }`;
  } else {
    el.innerHTML = `<span class="ls-marker__pulse"></span><span class="ls-marker__badge">${icons[marker.kind]}</span>`;
  }
  return el;
}

/** Real interactive MapLibre canvas. Rendered only in the browser. */
export default function MapCanvas({
  markers,
  onSelect,
  onReady,
  onUserPosition,
  focusId,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Map<string, MapLibreMarker>>(new Map());
  const geolocateRef = useRef<GeolocateControl | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [LIMASSOL.lng, LIMASSOL.lat],
      zoom: 14.2,
      pitch: 52,
      bearing: -18,
      maxPitch: 70,
      attributionControl: { compact: true },
    });
    mapRef.current = map;

    // Extra detail: 3D buildings + brighter street/POI labels on the dark basemap.
    map.on("load", () => {
      const style = map.getStyle();
      const source = style.layers?.find(
        (l) => "source-layer" in l && (l as { "source-layer"?: string })["source-layer"] === "building",
      );
      const sourceId = (source as { source?: string } | undefined)?.source ?? "carto";
      if (map.getSource(sourceId) && !map.getLayer("ls-buildings")) {
        try {
          map.addLayer({
            id: "ls-buildings",
            type: "fill-extrusion",
            source: sourceId,
            "source-layer": "building",
            minzoom: 13,
            paint: {
              "fill-extrusion-color": "#1b2130",
              "fill-extrusion-opacity": 0.85,
              "fill-extrusion-base": 0,
              "fill-extrusion-height": [
                "interpolate",
                ["linear"],
                ["zoom"],
                13,
                0,
                16,
                ["coalesce", ["get", "render_height"], ["get", "height"], 12],
              ],
            },
          });
        } catch {
          /* style without building layer — skip silently */
        }
      }

      for (const layer of style.layers ?? []) {
        if (layer.type === "symbol" && /label|poi|place|road/i.test(layer.id)) {
          try {
            map.setPaintProperty(layer.id, "text-halo-width", 1.2);
            map.setPaintProperty(layer.id, "text-opacity", 1);
          } catch {
            /* ignore layers without text paint props */
          }
        }
      }
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

    const geolocate = new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
      showUserLocation: true,
    });
    geolocateRef.current = geolocate;
    map.addControl(geolocate, "bottom-right");
    geolocate.on("geolocate", (event: unknown) => {
      const coords = (event as GeolocationPosition | undefined)?.coords;
      if (coords) onUserPosition?.({ lat: coords.latitude, lng: coords.longitude });
    });

    onReady?.({
      locate: () => geolocateRef.current?.trigger(),
      flyTo: (lat, lng, zoom = 15) => map.flyTo({ center: [lng, lat], zoom, duration: 900 }),
    });

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const store = markersRef.current;
    const next = new Set(markers.map((m) => m.id));

    store.forEach((instance, id) => {
      if (!next.has(id)) {
        instance.remove();
        store.delete(id);
      }
    });

    for (const marker of markers) {
      const existing = store.get(marker.id);
      if (existing) {
        existing.setLngLat([marker.lng, marker.lat]);
        continue;
      }
      const el = buildElement(marker, marker.id === focusId);
      el.addEventListener("click", (event) => {
        event.stopPropagation();
        selectRef.current(marker);
      });
      const instance = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([marker.lng, marker.lat])
        .addTo(map);
      store.set(marker.id, instance);
    }
  }, [markers, focusId]);

  // Fly to a freshly created status
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusId) return;
    const target = markers.find((m) => m.id === focusId);
    if (target) map.flyTo({ center: [target.lng, target.lat], zoom: 15.5, duration: 1200 });
  }, [focusId, markers]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="size-full" />
    </div>
  );
}
