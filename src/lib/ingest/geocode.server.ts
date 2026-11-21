/**
 * Coordinates for external events — cached, bounded, and biased to the resolved Cyprus city.
 *
 * A marker on the Map must never be a guess: we only accept a geocoder result
 * that lands near the event's resolved city, and everything else stays coordinate-less
 * (still listed in Discover, just not pinned). Results are cached in
 * `external_geocode_cache` so re-runs cost nothing.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { fetchJson, delay } from "./fetch.server";
import { normalizeText } from "./normalize.server";
import type { SupportedCity } from "./cities.server";

type Admin = SupabaseClient<Database>;

/** Municipality/district feeds may cover suburbs; anything farther is untrusted. */
const MAX_DISTANCE_KM = 30;
const CACHE_TTL_DAYS = 60;

export type GeoPoint = { lat: number; lng: number; label: string | null };

export type GeocodeFeature = {
  center?: [number, number];
  place_name?: string;
  relevance?: number;
  place_type?: string[];
};

const LOCATION_STOP_WORDS = new Set([
  "cyprus", "road", "street", "avenue", "ave", "district", "centre", "center",
]);

function locationTokens(value: string, city: SupportedCity): string[] {
  const ignored = new Set([
    ...LOCATION_STOP_WORDS,
    normalizeText(city.name),
    ...city.aliases.map(normalizeText),
  ]);
  return [...new Set(
    normalizeText(value)
      .split(/\s+/)
      .filter((token) => token.length >= 4 && !ignored.has(token)),
  )];
}

/**
 * Only a concrete, high-confidence venue/address whose returned label actually
 * matches the requested venue/address is honest enough for a pin.
 */
export function trustedGeocodePoint(
  feature: GeocodeFeature | undefined,
  city: SupportedCity,
  query: string,
): GeoPoint | null {
  if (!feature?.center || !feature.place_name) return null;
  const [lng, lat] = feature.center;
  const concrete = feature.place_type?.some((type) => type === "poi" || type === "address");
  if (!concrete || (feature.relevance ?? 0) < 0.8) return null;
  if (!isCoordinateNearCity(lat, lng, city)) return null;

  // Require the returned label to retain the resolved city context. A familiar
  // street or POI name in a neighbouring suburb is not enough for a map pin.
  const returnedLabel = normalizeText(feature.place_name);
  const cityNames = [city.name, ...city.aliases].map(normalizeText);
  if (!cityNames.some((name) => name && returnedLabel.includes(name))) return null;

  const requested = locationTokens(query, city);
  const returned = new Set(locationTokens(feature.place_name, city));
  const matches = requested.filter((token) => returned.has(token)).length;
  const required = Math.min(2, requested.length);
  if (!required || matches < required) return null;

  return { lat, lng, label: feature.place_name };
}

function distanceFromCityKm(lat: number, lng: number, city: SupportedCity): number {
  const dLat = (lat - city.lat) * 111;
  const dLng = (lng - city.lng) * 111 * Math.cos((city.lat * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

export function isCoordinateNearCity(lat: number, lng: number, city: SupportedCity): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng)
    && distanceFromCityKm(lat, lng, city) <= (city.radiusKm ?? MAX_DISTANCE_KM);
}

/** Prefer the closest high-confidence candidate, not Mapbox's first result. */
export function bestTrustedGeocodePoint(
  features: GeocodeFeature[],
  city: SupportedCity,
  query: string,
): GeoPoint | null {
  return features
    .map((feature) => ({ feature, point: trustedGeocodePoint(feature, city, query) }))
    .filter((entry): entry is { feature: GeocodeFeature; point: GeoPoint } => Boolean(entry.point))
    .sort((a, b) => {
      const aScore =
        (a.feature.relevance ?? 0) * 100 - distanceFromCityKm(a.point.lat, a.point.lng, city);
      const bScore =
        (b.feature.relevance ?? 0) * 100 - distanceFromCityKm(b.point.lat, b.point.lng, city);
      return bScore - aScore;
    })[0]?.point ?? null;
}

function cacheKey(query: string, city: SupportedCity) {
  // v4 invalidates points whose returned label did not match the requested venue/address.
  return normalizeText(`v5 ${city.name} ${query}`).slice(0, 180);
}

function token(): string | null {
  const value =
    (import.meta.env.VITE_LOVABLE_CONNECTOR_MAPBOX_PUBLIC_TOKEN as string | undefined) ?? null;
  return value && value.length > 10 ? value : null;
}

export function geocodeQuery(parts: {
  venueName: string | null;
  address: string | null;
  city: string | null;
}, city?: SupportedCity): string | null {
  const pieces = [parts.venueName, parts.address, parts.city, city?.country ?? "Cyprus"]
    .filter((piece): piece is string => Boolean(piece && piece.trim()))
    .map((piece) => piece.trim());
  if (!parts.venueName && !parts.address) return null; // A city name alone is not a venue.
  return [...new Set(pieces)].join(", ").slice(0, 250);
}

/** Cache-first geocode. Returns null when the answer is unknown or untrusted. */
export async function geocodeCached(
  admin: Admin,
  query: string,
  city: SupportedCity,
): Promise<GeoPoint | null> {
  const key = cacheKey(query, city);
  if (!key) return null;

  const { data: cached } = await admin
    .from("external_geocode_cache")
    .select("lat, lng, resolved_label, updated_at")
    .eq("lookup_key", key)
    .maybeSingle();

  const fresh =
    cached &&
    Date.now() - new Date(cached.updated_at).getTime() < CACHE_TTL_DAYS * 24 * 3600 * 1000;
  if (fresh) {
    if (cached.lat == null || cached.lng == null) return null; // known negative
    return { lat: cached.lat, lng: cached.lng, label: cached.resolved_label };
  }

  let point: GeoPoint | null = null;
  const accessToken = token();
  if (accessToken) {
    try {
      await delay(120);
      const url =
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json` +
        `?limit=5&language=en&proximity=${city.lng},${city.lat}` +
        `&bbox=${(city.bounds ?? [32.2, 34.3, 34.7, 35.8]).join(",")}&access_token=${accessToken}`;
      const json = await fetchJson<{ features?: GeocodeFeature[] }>(url);
      point = bestTrustedGeocodePoint(json.features ?? [], city, query);
    } catch (error) {
      console.error("[ingest] geocode failed", error);
      return null; // do not cache transport failures as negatives
    }
  }

  await admin.from("external_geocode_cache").upsert(
    {
      lookup_key: key,
      query,
      lat: point?.lat ?? null,
      lng: point?.lng ?? null,
      resolved_label: point?.label ?? null,
      provider: accessToken ? "mapbox" : "none",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "lookup_key" },
  );

  return point;
}
