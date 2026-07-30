/** Geography helpers shared by the map canvas, the overlay UI and the Live flow. */

/** Limassol, Cyprus — the launch city of Live Social. */
export const LIMASSOL: { lat: number; lng: number } = { lat: 34.6885, lng: 33.0365 };

export type MarkerKind = "person" | "event" | "community" | "place";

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
  if (meters < 950) return `${Math.max(10, Math.round(meters / 10) * 10)} м`;
  return `${(meters / 1000).toFixed(1).replace(".", ",")} км`;
}

export function formatRemaining(expiresAt?: string | null): string | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return "Завершено";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `Ещё ${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `Ещё ${hours} ч ${rest} мин` : `Ещё ${hours} ч`;
}

/** Stable pseudo-offset so backend rows without coordinates still land near the city. */
export function scatterAround(
  seed: string,
  base: { lat: number; lng: number } = LIMASSOL,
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

/** Lively demo layer so the map is never empty while the city fills up. */
export const demoMarkers: MapMarker[] = [
  {
    id: "demo-anna",
    kind: "person",
    title: "Аня",
    activity: "Кофе",
    intention: "Ищу компанию",
    accent: "live",
    lat: 34.6799,
    lng: 33.0442,
    image: "https://i.pravatar.cc/160?img=47",
    expiresAt: new Date(Date.now() + 75 * 60_000).toISOString(),
  },
  {
    id: "demo-mark",
    kind: "person",
    title: "Марк",
    activity: "Теннис",
    intention: "Ищу партнёра",
    accent: "live",
    lat: 34.7005,
    lng: 33.0561,
    image: "https://i.pravatar.cc/160?img=12",
    expiresAt: new Date(Date.now() + 110 * 60_000).toISOString(),
  },
  {
    id: "demo-lena",
    kind: "person",
    title: "Лена",
    activity: "Бег",
    intention: "Планирую пробежку",
    accent: "live",
    lat: 34.6905,
    lng: 33.0155,
    image: "https://i.pravatar.cc/160?img=32",
    expiresAt: new Date(Date.now() + 40 * 60_000).toISOString(),
  },
  {
    id: "demo-jam",
    kind: "event",
    title: "Джем на крыше",
    activity: "Музыка",
    intention: "34 человека идут",
    accent: "live",
    lat: 34.6752,
    lng: 33.0431,
    expiresAt: new Date(Date.now() + 3 * 60 * 60_000).toISOString(),
  },
  {
    id: "demo-signal",
    kind: "place",
    title: "Bar Signal",
    activity: "Бар",
    intention: "Оживлённо · 12 человек здесь",
    accent: "social",
    lat: 34.6743,
    lng: 33.0384,
  },
  {
    id: "demo-founders",
    kind: "community",
    title: "Limassol Founders",
    activity: "Нетворкинг",
    intention: "412 участников",
    accent: "social",
    lat: 34.7062,
    lng: 33.0301,
  },
];
