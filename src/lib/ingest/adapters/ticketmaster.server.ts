/**
 * Ticketmaster Discovery API — optional.
 *
 * Runs only when `TICKETMASTER_API_KEY` is configured server-side; without a
 * key the adapter reports itself as skipped instead of failing the run.
 * Scoped to Cyprus and geo-filtered around Limassol.
 */
import { fetchJson, delay } from "../fetch.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter } from "../types";

const API = "https://app.ticketmaster.com/discovery/v2/events.json";
const LIMASSOL = { lat: 34.7071, lng: 33.0226 };

type TmEvent = {
  id?: string;
  name?: string;
  url?: string;
  info?: string;
  description?: string;
  dates?: {
    start?: { dateTime?: string; localDate?: string; localTime?: string; timeZone?: string };
    end?: { dateTime?: string };
    timezone?: string;
    status?: { code?: string };
  };
  classifications?: { segment?: { name?: string }; genre?: { name?: string } }[];
  images?: { url?: string; width?: number }[];
  priceRanges?: { min?: number; max?: number; currency?: string }[];
  _embedded?: {
    venues?: {
      name?: string;
      city?: { name?: string };
      address?: { line1?: string };
      location?: { latitude?: string; longitude?: string };
    }[];
  };
};

export const ticketmasterAdapter: ExternalEventAdapter = {
  source: "ticketmaster",
  async run(window): Promise<AdapterResult> {
    const apiKey = process.env["TICKETMASTER_API_KEY"];
    if (!apiKey)
      return {
        source: "ticketmaster",
        candidates: [],
        skipped: 0,
        error: "skipped: TICKETMASTER_API_KEY is not configured",
      };

    const candidates: AdapterResult["candidates"] = [];
    let skipped = 0;
    try {
      for (let page = 0; page < 5; page += 1) {
        const url =
          `${API}?apikey=${encodeURIComponent(apiKey)}&countryCode=CY&size=100&page=${page}` +
          `&latlong=${LIMASSOL.lat},${LIMASSOL.lng}&radius=30&unit=km` +
          `&startDateTime=${window.fromIso.slice(0, 19)}Z&endDateTime=${window.toIso.slice(0, 19)}Z`;
        const json = await fetchJson<{
          _embedded?: { events?: TmEvent[] };
          page?: { totalPages?: number };
        }>(url);
        const events = json._embedded?.events ?? [];
        for (const event of events) {
          const venue = event._embedded?.venues?.[0];
          const startsAt =
            event.dates?.start?.dateTime ??
            (event.dates?.start?.localDate
              ? `${event.dates.start.localDate}T${event.dates.start.localTime ?? "19:00:00"}Z`
              : null);
          if (!event.id || !event.name || !event.url || !startsAt) {
            skipped += 1;
            continue;
          }
          const price = event.priceRanges?.[0];
          const lat = venue?.location?.latitude
            ? Number.parseFloat(venue.location.latitude)
            : null;
          const lng = venue?.location?.longitude
            ? Number.parseFloat(venue.location.longitude)
            : null;
          candidates.push({
            source: "ticketmaster",
            sourceEventId: event.id,
            sourceUrl: event.url,
            title: event.name,
            description: (event.info ?? event.description ?? null)?.slice(0, 2000) ?? null,
            startsAt: new Date(startsAt).toISOString(),
            endsAt: event.dates?.end?.dateTime
              ? new Date(event.dates.end.dateTime).toISOString()
              : null,
            timezone: event.dates?.start?.timeZone ?? event.dates?.timezone ?? CYPRUS_TZ,
            isAllDay: !event.dates?.start?.localTime,
            venueName: venue?.name ?? null,
            address: venue?.address?.line1 ?? null,
            city: venue?.city?.name ?? null,
            latitude: lat != null && Number.isFinite(lat) ? lat : null,
            longitude: lng != null && Number.isFinite(lng) ? lng : null,
            category: normalizeExternalCategory(
              (event.classifications ?? []).flatMap((entry) => [
                entry.segment?.name ?? null,
                entry.genre?.name ?? null,
              ]),
              event.name,
            ),
            imageUrl:
              [...(event.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ??
              null,
            priceMin: price?.min ?? null,
            priceMax: price?.max ?? null,
            currency: price?.currency ?? null,
            isFree: price?.min === 0 ? true : price?.min ? false : null,
            sourceUpdatedAt: null,
            cancelled: event.dates?.status?.code === "cancelled",
          });
        }
        if (page + 1 >= (json.page?.totalPages ?? 1)) break;
        await delay(400);
      }
      return { source: "ticketmaster", candidates, skipped };
    } catch (error) {
      return {
        source: "ticketmaster",
        candidates,
        skipped,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
