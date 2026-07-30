/** Browser-side geocoding via the Mapbox public token (browser-only usage). */
export type GeocodeResult = { lat: number; lng: number; label: string };

export async function geocodeAddress(query: string): Promise<GeocodeResult | null> {
  const token = import.meta.env.VITE_LOVABLE_CONNECTOR_MAPBOX_PUBLIC_TOKEN as string | undefined;
  if (!token) throw new Error("Геокодирование недоступно: карта не настроена");

  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json` +
    `?limit=1&language=ru&country=cy&proximity=33.0365,34.6885&access_token=${token}`;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Не удалось найти адрес (${response.status})`);

  const json = (await response.json()) as {
    features?: { center?: [number, number]; place_name?: string }[];
  };
  const first = json.features?.[0];
  if (!first?.center) return null;
  return { lng: first.center[0], lat: first.center[1], label: first.place_name ?? query };
}
