/** Geography helpers shared by the map canvas, the overlay UI and the Live flow. */
import { getLocale, translate } from "@/i18n";

export type MarkerKind = "person" | "event" | "community" | "place" | "external" | "court";

export type MapMarker = {
  id: string;
  kind: MarkerKind;
  title: string;
  /** Activity label, e.g. "Теннис". */
  activity: string;
  /** What the person wants right now, e.g. "Ищу партнёра". */
  intention: string;
  accent: "live" | "social";
  lat: number;
  lng: number;
  image?: string | null;
  /** ISO timestamp — drives the "remaining time" line. */
  expiresAt?: string | null;
  isMine?: boolean;
  /** Interest ids — shown in the bottom sheet for people. */
  interests?: string[];
  bio?: string | null;
  /** Profile id behind a person marker (for actions like "Say Hi"). */
  userId?: string | null;
  /** Produced by the development simulator — always rendered with a badge. */
  isDemo?: boolean;
  /** Owner-only place awaiting moderation — rendered muted with a "На модерации" badge. */
  pending?: boolean;
  /** Time-based emphasis for events: subtle when starting soon, strongest when live. */
  emphasis?: "soon" | "live";
  /** Community layer this person/event belongs to (null = shared with everyone). */
  communityId?: string | null;
  /** Attribution for community-scoped markers — never a full database row. */
  communityName?: string | null;
  communitySlug?: string | null;
  /** Imported public listing: which source it came from (attribution). */
  externalSource?: string | null;
  /** Host/creator identity of an event marker. */
  hostId?: string | null;
  /** Pretty URL slug for community markers (/c/<slug>). */
  slug?: string | null;
  // Court-specific
  phone?: string | null;
  courtCount?: number | null;
  surface?: string | null;
  indoor?: boolean | null;
  outdoor?: boolean | null;
  notes?: string | null;
};

const EARTH_RADIUS_M = 6_371_000;

export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function formatDistance(meters: number): string {
  const locale = getLocale();
  if (meters < 950) {
    return translate(locale, "units.meters", {
      value: Math.max(10, Math.round(meters / 10) * 10),
    });
  }
  const km = (meters / 1000).toFixed(1);
  return translate(locale, "units.kilometers", {
    value: locale === "ru" ? km.replace(".", ",") : km,
  });
}

export function formatRemaining(expiresAt?: string | null): string | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  const locale = getLocale();
  if (ms <= 0) return translate(locale, "units.finished");
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return translate(locale, "units.remainingMinutes", { minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest
    ? translate(locale, "units.remainingHoursMinutes", { hours, minutes: rest })
    : translate(locale, "units.remainingHours", { hours });
}

/**
 * How far from the active city centre an entity may sit and still belong to
 * this city view. Geographic filtering replaces unreliable city-name matching.
 */
export const CITY_VIEW_RADIUS_M = 60_000;

export function isWithinCityView(
  point: { lat: number; lng: number },
  center: { lat: number; lng: number },
  radiusM = CITY_VIEW_RADIUS_M,
): boolean {
  return distanceMeters(point, center) <= radiusM;
}

export type BoundingBox = { minLat: number; maxLat: number; minLng: number; maxLng: number };

/**
 * Server-side prefilter for the city view.
 *
 * A query that takes `limit` rows globally and only then filters by distance can
 * fill its budget with rows from other cities and make a busy city look quiet.
 * So coordinate-bearing queries get this cheap latitude/longitude box (a slight
 * over-approximation of the circle) BEFORE the limit; the exact circular
 * `isWithinCityView` check still runs on the client afterwards.
 */
export function cityBoundingBox(
  center: { lat: number; lng: number },
  radiusM = CITY_VIEW_RADIUS_M,
): BoundingBox {
  const latDelta = (radiusM / 111_320) * 1.05;
  const cos = Math.max(0.05, Math.cos((center.lat * Math.PI) / 180));
  const lngDelta = Math.min(180, (radiusM / (111_320 * cos)) * 1.05);
  return {
    minLat: Math.max(-90, center.lat - latDelta),
    maxLat: Math.min(90, center.lat + latDelta),
    minLng: Math.max(-180, center.lng - lngDelta),
    maxLng: Math.min(180, center.lng + lngDelta),
  };
}

/**
 * Stable pseudo-offset — DEMO/simulator markers only.
 * Real entities are never placed with a fallback position: an entity without
 * coordinates is simply not shown on the map.
 */
export function scatterAround(
  seed: string,
  base: { lat: number; lng: number },
  radiusKm = 1.4,
): { lat: number; lng: number } {
  let hash = 7;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100003;
  const angle = ((hash % 360) * Math.PI) / 180;
  const dist = (((hash >> 3) % 100) / 100) * radiusKm;
  return {
    lat: base.lat + (dist / 111) * Math.sin(angle),
    lng: base.lng + (dist / (111 * Math.cos((base.lat * Math.PI) / 180))) * Math.cos(angle),
  };
}

/**
 * Lively demo layer so a fresh map is never empty while a city fills up.
 * Positions are generated around the active city — nothing is hardcoded.
 */
export function makeDemoMarkers(base: { lat: number; lng: number }): MapMarker[] {
  const seeds: Omit<MapMarker, "lat" | "lng">[] = [
    {
      id: "demo-anna",
      kind: "person",
      title: "Anna",
      activity: "Coffee",
      intention: "Looking for company",
      accent: "live",
      image: "https://i.pravatar.cc/160?img=47",
      expiresAt: new Date(Date.now() + 75 * 60_000).toISOString(),
      isDemo: true,
    },
    {
      id: "demo-mark",
      kind: "person",
      title: "Mark",
      activity: "Tennis",
      intention: "Looking for a partner",
      accent: "live",
      image: "https://i.pravatar.cc/160?img=12",
      expiresAt: new Date(Date.now() + 110 * 60_000).toISOString(),
      isDemo: true,
    },
    {
      id: "demo-lena",
      kind: "person",
      title: "Lena",
      activity: "Running",
      intention: "Planning a run",
      accent: "live",
      image: "https://i.pravatar.cc/160?img=32",
      expiresAt: new Date(Date.now() + 40 * 60_000).toISOString(),
      isDemo: true,
    },
    {
      id: "demo-jam",
      kind: "event",
      title: "Rooftop jam",
      activity: "Music",
      intention: "34 people going",
      accent: "live",
      expiresAt: new Date(Date.now() + 3 * 60 * 60_000).toISOString(),
      isDemo: true,
    },
  ];

  return seeds.map((seed) => ({ ...seed, ...scatterAround(seed.id, base, 2.2) }));
}
