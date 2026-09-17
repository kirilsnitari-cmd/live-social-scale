/**
 * Coordinates for external events — cached, bounded, Limassol-biased.
 *
 * A marker on the Map must never be a guess: we only accept a geocoder result
 * that lands inside the Limassol area, and everything else stays coordinate-less
 * (still listed in Discover, just not pinned). Results are cached in
 * `external_geocode_cache` so re-runs cost nothing.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { fetchJson, delay } from "./fetch.server";
import { normalizeText } from "./normalize.server";

type Admin = SupabaseClient<Database>;

const LIMASSOL = { lat: 34.7071, lng: 33.0226 };
/** Anything further than this from the city centre is not trusted. */
const MAX_DISTANCE_KM = 35;
const CACHE_TTL_DAYS = 60;

export type GeoPoint = { lat: number; lng: number; label: string | null };

function withinLimassol(lat: number, lng: number): boolean {
  const dLat = (lat - LIMASSOL.lat) * 111;
  const dLng = (lng - LIMASSOL.lng) * 111 * Math.cos((LIMASSOL.lat * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng) <= MAX_DISTANCE_KM;
}

function cacheKey(query: string) {
  return normalizeText(query).slice(0, 180);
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
}): string | null {
  const pieces = [parts.venueName, parts.address, parts.city ?? "Limassol", "Cyprus"]
    .filter((piece): piece is string => Boolean(piece && piece.trim()))
    .map((piece) => piece.trim());
  if (!parts.venueName && !parts.address) return null; // "Limassol, Cyprus" alone is useless
  return [...new Set(pieces)].join(", ").slice(0, 250);
}

/** Cache-first geocode. Returns null when the answer is unknown or untrusted. */
export async function geocodeCached(admin: Admin, query: string): Promise<GeoPoint | null> {
  const key = cacheKey(query);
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
        `?limit=1&language=en&proximity=${LIMASSOL.lng},${LIMASSOL.lat}` +
        `&bbox=32.4,34.5,33.6,35.0&access_token=${accessToken}`;
      const json = await fetchJson<{
        features?: { center?: [number, number]; place_name?: string }[];
      }>(url);
      const feature = json.features?.[0];
      if (feature?.center) {
        const [lng, lat] = feature.center;
        if (withinLimassol(lat, lng)) point = { lat, lng, label: feature.place_name ?? null };
      }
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
