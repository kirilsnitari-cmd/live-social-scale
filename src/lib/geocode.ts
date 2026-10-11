/** Browser-side geocoding via the Mapbox public token (browser-only usage). */
import { getLocale } from "@/i18n";

export type GeocodeResult = { lat: number; lng: number; label: string };

export type CitySuggestion = {
  id: string;
  name: string;
  label: string;
  lat: number;
  lng: number;
  countryCode: string | null;
};

function token(): string {
  const value = import.meta.env.VITE_LOVABLE_CONNECTOR_MAPBOX_PUBLIC_TOKEN as string | undefined;
  if (!value) throw new Error("Geocoding is unavailable: the map is not configured");
  return value;
}

function baseUrl(query: string) {
  return `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`;
}

/**
 * Address lookup, biased towards the caller's current position when known.
 * No country is hardcoded — the app works in any city in the world.
 */
export async function geocodeAddress(
  query: string,
  near?: { lat: number; lng: number } | null,
  options?: { requireVenue?: boolean },
): Promise<GeocodeResult | null> {
  const params = new URLSearchParams({
    limit: "1",
    language: getLocale(),
    access_token: token(),
  });
  if (near) params.set("proximity", `${near.lng},${near.lat}`);
  if (options?.requireVenue) params.set("types", "address,poi");

  const response = await fetch(`${baseUrl(query)}?${params.toString()}`);
  if (!response.ok) throw new Error(`Address lookup failed (${response.status})`);

  const json = (await response.json()) as {
    features?: {
      center?: [number, number];
      place_name?: string;
      place_type?: string[];
    }[];
  };
  const first = json.features?.[0];
  if (!first?.center) return null;
  if (
    options?.requireVenue &&
    !first.place_type?.some((type) => type === "address" || type === "poi")
  )
    return null;
  return {
    lng: first.center[0],
    lat: first.center[1],
    label: first.place_name ?? query,
  };
}

type MapboxFeature = {
  id?: string;
  text?: string;
  place_name?: string;
  center?: [number, number];
  properties?: { short_code?: string };
  context?: { id: string; text: string; short_code?: string }[];
};

function toSuggestion(feature: MapboxFeature): CitySuggestion | null {
  if (!feature.center || !feature.text) return null;
  const country = feature.context?.find((entry) => entry.id.startsWith("country"));
  return {
    id: feature.id ?? `${feature.center[0]},${feature.center[1]}`,
    name: feature.text,
    label: feature.place_name ?? feature.text,
    lng: feature.center[0],
    lat: feature.center[1],
    countryCode:
      (country?.short_code ?? feature.properties?.short_code ?? null)?.toUpperCase() ?? null,
  };
}

/** City autocomplete — worldwide, no country filter. */
export async function searchCities(query: string, limit = 6): Promise<CitySuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const params = new URLSearchParams({
    types: "place,locality",
    limit: String(limit),
    language: getLocale(),
    access_token: token(),
  });
  const response = await fetch(`${baseUrl(trimmed)}?${params.toString()}`);
  if (!response.ok) throw new Error(`City lookup failed (${response.status})`);
  const json = (await response.json()) as { features?: MapboxFeature[] };
  return (json.features ?? []).map(toSuggestion).filter(Boolean) as CitySuggestion[];
}

/** Turn device coordinates into the closest city name. */
export async function reverseGeocodeCity(lat: number, lng: number): Promise<CitySuggestion | null> {
  const params = new URLSearchParams({
    types: "place,locality",
    limit: "1",
    language: getLocale(),
    access_token: token(),
  });
  const response = await fetch(`${baseUrl(`${lng},${lat}`)}?${params.toString()}`);
  if (!response.ok) return null;
  const json = (await response.json()) as { features?: MapboxFeature[] };
  const first = json.features?.[0];
  if (!first) return null;
  const suggestion = toSuggestion(first);
  // Keep the precise device position; only the label comes from Mapbox.
  return suggestion ? { ...suggestion, lat, lng } : null;
}
