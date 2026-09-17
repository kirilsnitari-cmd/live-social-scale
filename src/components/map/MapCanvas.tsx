import { memo, useEffect, useRef } from "react";
import * as mapboxgl from "mapbox-gl/esm";
import type { GeoJSONSource, Map as MapboxMap, Marker as MapboxMarker } from "mapbox-gl/esm";
import "mapbox-gl/dist/mapbox-gl.css";
import type { FeatureCollection, Point } from "geojson";

import { getLocale, translate } from "@/i18n";
import type { MapMarker } from "@/lib/geo";
import { useI18n } from "@/i18n";

/** Light-first Mapbox basemap. */
const STYLE_URL = "mapbox://styles/mapbox/light-v11";
const SOURCE_ID = "ls-points";

/**
 * LiveSocial basemap palette. The stock light style is neutral grey, which made
 * the whole product read as a utility app; these values warm the land, make
 * water genuinely blue and give parks and buildings a soft branded tint.
 * Applied by repainting the existing style layers — no custom style asset.
 */
const BASEMAP = {
  /* Pearl land with a faint lilac cast — never grey. */
  land: "#F7F6FC",
  /* Sea must read as Mediterranean aqua at a glance — the coastline is the
     strongest orienting element on a coastal-city map. */
  water: "#C7EDF7",
  park: "#DDF2E6",
  /* Dense greenery goes one step deeper than general parks. */
  forest: "#CFEBD9",
  building: "#EBE6F5",
  road: "#FFFFFF",
  roadCasing: "#E6E0F2",
  /* Labels stay quiet so markers own the attention. */
  label: "#5E6474",
  labelSecondary: "#9AA1AE",
  labelHalo: "#FFFFFF",
} as const;

/** Recolour the stock light style in place; unknown layers are skipped. */
function paintBasemap(map: MapboxMap) {
  const layers = map.getStyle()?.layers ?? [];
  const paint = (id: string, prop: string, value: string) => {
    try {
      (map.setPaintProperty as (l: string, p: string, v: unknown) => void)(id, prop, value);
    } catch {
      /* layer/property not present in this style version — ignore */
    }
  };
  const set = paint;

  for (const layer of layers) {
    const id = layer.id;
    const type = layer.type;

    if (type === "background" || id === "land") {
      set(id, "background-color", BASEMAP.land);
      continue;
    }
    if (id.includes("water") || id.includes("bathymetry")) {
      if (type === "fill") set(id, "fill-color", BASEMAP.water);
      if (type === "line") set(id, "line-color", BASEMAP.water);
      continue;
    }
    if (id.includes("wood") || id.includes("forest") || id.includes("scrub")) {
      if (type === "fill") set(id, "fill-color", BASEMAP.forest);
      continue;
    }
    if (id.includes("park") || id.includes("pitch") || id.includes("landuse")) {
      if (type === "fill") set(id, "fill-color", BASEMAP.park);
      continue;
    }
    if (id.includes("building")) {
      if (type === "fill") set(id, "fill-color", BASEMAP.building);
      continue;
    }
    if (id.includes("road") || id.includes("bridge") || id.includes("tunnel")) {
      if (type === "line") {
        set(id, "line-color", id.includes("case") ? BASEMAP.roadCasing : BASEMAP.road);
      }
      continue;
    }
    if (type === "symbol") {
      // Primary place labels stay readable; everything else recedes.
      const primary = id.includes("settlement") || id.includes("place");
      paint(id, "text-color", primary ? BASEMAP.label : BASEMAP.labelSecondary);
      paint(id, "text-halo-color", BASEMAP.labelHalo);
    }
  }
}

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
  /** Currently opened marker — rendered highlighted. */
  selectedId?: string | null;
  /** Initial camera position — the active city, or a neutral world view. */
  initialCenter: { lat: number; lng: number };
  initialZoom: number;
};

const icons: Record<MapMarker["kind"], string> = {
  event: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/></svg>`,
  community: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>`,
  place: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  person: "",
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 5h16v14H4z"/><path d="M8 3v4M16 3v4M4 11h16"/><circle cx="12" cy="15" r="1.6"/></svg>`,
};

function buildElement(marker: MapMarker, isFocus: boolean) {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", marker.title);
  el.className = `ls-marker ls-marker--${marker.kind} ${isFocus ? "ls-marker--new" : ""} ${
    marker.pending ? "ls-marker--pending" : ""
  } ${marker.emphasis ? `ls-marker--${marker.emphasis}` : ""} ${
    // Identity colour (community = violet, place = mint, ...) belongs to the
    // category class in CSS. Only the *energy* dimension is decided here, as a
    // class — an inline `--accent` used to win over every category rule, which
    // is why places and events all rendered social blue.
    marker.accent === "live" ? "ls-marker--energy-live" : ""
  }`;

  if (marker.kind === "person") {
    const initials = marker.title.slice(0, 2).toUpperCase();
    const avatar = marker.image
      ? `<img src="${marker.image}" alt="" loading="lazy" decoding="async" />`
      : `<span class="ls-marker__initials">${initials}</span>`;
    el.innerHTML = `<span class="ls-marker__pulse"></span><span class="ls-marker__avatar">${avatar}</span>${
      marker.isMine
        ? `<span class="ls-marker__you">${translate(getLocale(), "map.you")}</span>`
        : ""
    }`;
  } else {
    el.innerHTML = `<span class="ls-marker__pulse"></span><span class="ls-marker__badge">${icons[marker.kind]}</span>${
      marker.pending
        ? `<span class="ls-marker__you">${translate(getLocale(), "map.inReview")}</span>`
        : ""
    }`;
  }
  return el;
}

function buildCluster(count: number) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "ls-cluster";
  el.setAttribute("aria-label", translate(getLocale(), "map.clusterLabel", { count }));
  el.innerHTML = `<span class="ls-cluster__ring"></span><span class="ls-cluster__count">${count}</span>`;
  if (count > 25) el.classList.add("ls-cluster--lg");
  else if (count > 9) el.classList.add("ls-cluster--md");
  return el;
}

function toCollection(markers: MapMarker[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: markers.map((m) => ({
      type: "Feature",
      id: undefined,
      properties: { id: m.id },
      geometry: { type: "Point", coordinates: [m.lng, m.lat] },
    })),
  };
}

/** Real interactive Mapbox GL canvas. Rendered only in the browser. */
function MapCanvas({
  markers,
  onSelect,
  onReady,
  onUserPosition,
  focusId,
  selectedId,
  initialCenter,
  initialZoom,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const loadedRef = useRef(false);
  /** Rendered HTML markers keyed by `p:<id>` or `c:<clusterId>`. */
  const renderedRef = useRef<Map<string, MapboxMarker>>(new Map());
  const geolocateRef = useRef<InstanceType<typeof mapboxgl.GeolocateControl> | null>(null);
  const dataRef = useRef<MapMarker[]>(markers);
  dataRef.current = markers;
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const focusRef = useRef(focusId);
  focusRef.current = focusId;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const syncRef = useRef<() => void>(() => {});
  /** Last geometry signature pushed into the GeoJSON source. */
  const signatureRef = useRef<string>("");

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const token = import.meta.env.VITE_LOVABLE_CONNECTOR_MAPBOX_PUBLIC_TOKEN as string | undefined;
    if (!token) {
      console.error("Mapbox public token is not configured");
      return;
    }
    mapboxgl.setAccessToken(token);

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [initialCenter.lng, initialCenter.lat],
      zoom: initialZoom,
      pitch: 50,
      bearing: -12,
      maxPitch: 70,
      antialias: false,
      cooperativeGestures: false,
      attributionControl: false,
    });
    mapRef.current = map;
    map.touchZoomRotate.enableRotation();
    map.scrollZoom.setWheelZoomRate(1 / 250);

    map.addControl(new mapboxgl.AttributionControl({ compact: true }), "bottom-left");
    // Mobile users pinch to zoom — the +/- pair only competes with the bottom
    // navigation there. Desktop keeps it, grouped above the locate button.
    const isTouchOnly =
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
    if (!isTouchOnly) {
      map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "bottom-right");
    }

    // One action = one control. The app owns the visible locate button, so the
    // Mapbox control is kept purely as the engine for the user dot / accuracy
    // circle and its own button is removed from the DOM.
    const geolocate = new mapboxgl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true },
      trackUserLocation: true,
      showUserHeading: true,
      showAccuracyCircle: true,
    });
    geolocateRef.current = geolocate;
    map.addControl(geolocate, "bottom-right");

    geolocate.on("geolocate", (event: unknown) => {
      const coords = (event as GeolocationPosition | undefined)?.coords;
      if (coords) onUserPosition?.({ lat: coords.latitude, lng: coords.longitude });
    });

    /** Rebuild the visible HTML markers from the clustered source. */
    const sync = () => {
      if (!loadedRef.current || !map.getSource(SOURCE_ID)) return;
      const store = renderedRef.current;
      const byId = new Map(dataRef.current.map((m) => [m.id, m] as const));
      const features = map.querySourceFeatures(SOURCE_ID);
      const seen = new Set<string>();

      for (const feature of features) {
        const raw = feature as unknown as {
          properties?: Record<string, unknown>;
          geometry?: Point;
        };
        const props = raw.properties ?? {};
        const geometry = raw.geometry;
        if (geometry?.type !== "Point") continue;
        const [lng, lat] = geometry.coordinates as [number, number];

        if (props.cluster) {
          const key = `c:${props.cluster_id}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (store.has(key)) continue;
          const el = buildCluster(Number(props.point_count ?? 0));
          el.addEventListener("click", (event) => {
            event.stopPropagation();
            const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
            source?.getClusterExpansionZoom(Number(props.cluster_id), (err, zoom) => {
              if (err || zoom == null) return;
              map.easeTo({
                center: [lng, lat],
                zoom: zoom + 0.4,
                duration: 700,
                easing: (t) => 1 - Math.pow(1 - t, 3),
              });
            });
          });
          store.set(
            key,
            new mapboxgl.Marker({ element: el, anchor: "center" }).setLngLat([lng, lat]).addTo(map),
          );
          continue;
        }

        const marker = byId.get(String(props.id));
        if (!marker) continue;
        const key = `p:${marker.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const existing = store.get(key);
        if (existing) {
          existing.setLngLat([marker.lng, marker.lat]);
          const el = existing.getElement();
          el.classList.toggle("ls-marker--selected", selectedRef.current === marker.id);
          // Time-based emphasis can flip while the marker stays mounted.
          el.classList.toggle("ls-marker--soon", marker.emphasis === "soon");
          el.classList.toggle("ls-marker--live", marker.emphasis === "live");
          continue;
        }
        const el = buildElement(marker, marker.id === focusRef.current);
        el.classList.toggle("ls-marker--selected", selectedRef.current === marker.id);
        el.addEventListener("click", (event) => {
          event.stopPropagation();
          selectRef.current(marker);
        });
        store.set(
          key,
          new mapboxgl.Marker({ element: el, anchor: "center" })
            .setLngLat([marker.lng, marker.lat])
            .addTo(map),
        );
      }

      store.forEach((instance, key) => {
        if (!seen.has(key)) {
          instance.remove();
          store.delete(key);
        }
      });
    };
    syncRef.current = sync;

    map.on("load", () => {
      // Warm, alive basemap before anything else paints on top of it.
      paintBasemap(map);

      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: toCollection(dataRef.current),
        cluster: true,
        clusterRadius: 58,
        clusterMaxZoom: 15,
      });
      // Invisible layer: keeps the clustered source queryable for HTML markers.
      map.addLayer({
        id: "ls-points-hit",
        type: "circle",
        source: SOURCE_ID,
        paint: { "circle-radius": 1, "circle-opacity": 0 },
      });

      if (!map.getLayer("ls-buildings")) {
        try {
          map.addLayer({
            id: "ls-buildings",
            type: "fill-extrusion",
            source: "composite",
            "source-layer": "building",
            filter: ["==", ["get", "extrude"], "true"],
            minzoom: 14,
            paint: {
              "fill-extrusion-color": BASEMAP.building,
              "fill-extrusion-opacity": 0.9,

              "fill-extrusion-base": ["get", "min_height"],
              "fill-extrusion-height": ["get", "height"],
            },
          });
        } catch {
          /* style without building data — skip silently */
        }
      }

      loadedRef.current = true;
      sync();
    });

    map.on("sourcedata", (e) => {
      if (e.sourceId === SOURCE_ID && e.isSourceLoaded) sync();
    });
    map.on("moveend", sync);
    map.on("zoomend", sync);

    onReady?.({
      locate: () => geolocateRef.current?.trigger(),
      flyTo: (lat, lng, zoom = 15) =>
        map.flyTo({ center: [lng, lat], zoom, duration: 1100, essential: true, curve: 1.5 }),
    });

    return () => {
      renderedRef.current.forEach((m) => m.remove());
      renderedRef.current.clear();
      loadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push data changes into the clustered source — only when geometry actually
  // changed, so unrelated UI state never rebuilds the marker layer.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (!source) return;
    const signature = markers
      .map((m) => `${m.id}:${m.lat.toFixed(5)}:${m.lng.toFixed(5)}:${m.emphasis ?? ""}`)
      .join("|");
    if (signature === signatureRef.current) return;
    signatureRef.current = signature;
    source.setData(toCollection(markers));
    syncRef.current();
  }, [markers]);

  // Selection highlight
  useEffect(() => {
    syncRef.current();
    renderedRef.current.forEach((instance, key) => {
      if (!key.startsWith("p:")) return;
      instance.getElement().classList.toggle("ls-marker--selected", key === `p:${selectedId}`);
    });
  }, [selectedId]);

  // Fly to a freshly created status
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusId) return;
    const target = markers.find((m) => m.id === focusId);
    if (target)
      map.flyTo({
        center: [target.lng, target.lat],
        zoom: 15.5,
        duration: 1400,
        essential: true,
        curve: 1.6,
      });
  }, [focusId, markers]);

  // The city changed (detected or picked manually) — move the camera there.
  // The map instance is kept mounted, so this is a camera move, not a remount.
  const cameraRef = useRef<string>("");
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const key = `${initialCenter.lat.toFixed(3)}:${initialCenter.lng.toFixed(3)}:${initialZoom}`;
    if (!cameraRef.current) {
      cameraRef.current = key;
      return;
    }
    if (cameraRef.current === key) return;
    cameraRef.current = key;
    map.flyTo({
      center: [initialCenter.lng, initialCenter.lat],
      zoom: initialZoom,
      duration: 1600,
      essential: true,
      curve: 1.5,
    });
  }, [initialCenter, initialZoom]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="size-full" />
    </div>
  );
}

/** Memoised: the canvas only re-renders when its props actually change. */
export default memo(MapCanvas);
