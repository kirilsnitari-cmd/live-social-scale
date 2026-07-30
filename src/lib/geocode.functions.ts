import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/mapbox";

/** Geocode a free-text address to coordinates (server-side, secret Mapbox token). */
export const geocodeAddress = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ query: z.string().min(3).max(200) }).parse(data))
  .handler(async ({ data }) => {
    const lovableKey = process.env.LOVABLE_API_KEY;
    const mapboxKey = process.env.MAPBOX_API_KEY;
    if (!lovableKey || !mapboxKey) throw new Error("Геокодирование недоступно: нет ключа Mapbox");

    const q = encodeURIComponent(data.query);
    const response = await fetch(
      `${GATEWAY_URL}/geocoding/v5/mapbox.places/${q}.json?limit=1&country=cy&proximity=33.0365,34.6885`,
      {
        headers: {
          Authorization: `Bearer ${lovableKey}`,
          "X-Connection-Api-Key": mapboxKey,
        },
      },
    );
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Mapbox geocoding failed [${response.status}]: ${body}`);
    }
    const json = (await response.json()) as {
      features?: { center?: [number, number]; place_name?: string }[];
    };
    const first = json.features?.[0];
    if (!first?.center) return null;
    return { lng: first.center[0], lat: first.center[1], label: first.place_name ?? data.query };
  });
