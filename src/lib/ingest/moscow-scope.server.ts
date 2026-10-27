import type { SupportedCity } from "./cities.server.ts";

/** Deliberately outside SUPPORTED_CITIES: the production Cyprus job cannot select it. */
export const MOSCOW_SCOPE: SupportedCity = {
  name: "Moscow", lat: 55.7558, lng: 37.6173,
  aliases: ["moscow", "москва", "moskva", "мск"],
  country: "Russia", bounds: [36.4, 55.0, 38.4, 56.2], radiusKm: 60,
};

export function coordinateInScope(lat: number | null, lng: number | null, city: SupportedCity): boolean {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const [west, south, east, north] = city.bounds ?? [32.2, 34.3, 34.7, 35.8];
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

export function scopeMatches(city: string | null, scope: SupportedCity): boolean {
  const normalized = (city ?? "").trim().toLowerCase();
  return [scope.name.toLowerCase(), ...scope.aliases].includes(normalized);
}

/** Conservative cross-source key: retain session time and title numbers. */
export function occurrenceFingerprint(candidate: {
  title: string; startsAt: string; venueName: string | null; address: string | null; city: string | null;
}): string {
  const normalized = (value: string | null) => (value ?? "").normalize("NFKD")
    .toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  return JSON.stringify(["occurrence-v1", normalized(candidate.city), normalized(candidate.title),
    new Date(candidate.startsAt).toISOString(), normalized(candidate.venueName ?? candidate.address)]);
}
