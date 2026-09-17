/**
 * Official venue calendars and the main Cyprus ticket calendar.
 *
 * These sites expose schema.org Event JSON-LD for search engines. Reading that
 * machine-readable data is more stable than coupling ingestion to card CSS.
 */
import { fetchText } from "../fetch.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter, type ExternalSource } from "../types";
import { parseSourceLocalDate, parseSourceLocalDateTime } from "../normalize.server";

type Json = Record<string, unknown>;
type VenueConfig = {
  source: ExternalSource;
  url: string;
  defaultVenue: string;
};

const configs: VenueConfig[] = [
  { source: "etko", url: "https://etkocyprus.com/events", defaultVenue: "ETKO" },
  {
    source: "city_of_dreams",
    url: "https://www.cityofdreamsmed.com.cy/en/whatson",
    defaultVenue: "City of Dreams Mediterranean",
  },
  { source: "pattihio", url: "https://www.pattihio.com.cy/", defaultVenue: "Pattihio Theatre" },
  { source: "rialto", url: "https://www.rialto.com.cy/?lang=EN", defaultVenue: "Rialto Theatre" },
  {
    source: "soldout_tickets",
    url: "https://www.soldoutticketbox.com/en/events",
    defaultVenue: "Limassol",
  },
];

function decodeHtml(value: string) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#(?:x27|39);/gi, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function text(value: unknown): string | null {
  if (typeof value === "string") return decodeHtml(value.replace(/<[^>]*>/g, " ")).slice(0, 2000) || null;
  if (value && typeof value === "object" && "name" in value) return text((value as Json).name);
  return null;
}

function values(node: unknown, output: Json[] = []): Json[] {
  if (Array.isArray(node)) {
    for (const item of node) values(item, output);
  } else if (node && typeof node === "object") {
    const object = node as Json;
    const kind = object["@type"];
    if (kind === "Event" || (Array.isArray(kind) && kind.includes("Event"))) output.push(object);
    for (const value of Object.values(object)) values(value, output);
  }
  return output;
}

export function parseEventJsonLd(html: string): Json[] {
  const scripts = [...html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )];
  const events: Json[] = [];
  for (const match of scripts) {
    try {
      values(JSON.parse(match[1].trim()), events);
    } catch {
      // A malformed analytics/schema block must not break the whole source.
    }
  }
  return events;
}

function iso(value: unknown, allDayHour = 9): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split("-");
    return parseSourceLocalDate(`${day}/${month}/${year}`, allDayHour, 0);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    return parseSourceLocalDateTime(raw, CYPRUS_TZ);
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function addressOf(location: unknown): { venue: string | null; address: string | null; city: string | null; lat: number | null; lng: number | null } {
  if (!location || typeof location !== "object") {
    return { venue: text(location), address: null, city: null, lat: null, lng: null };
  }
  const object = location as Json;
  const address = object.address;
  const addressObject = address && typeof address === "object" ? (address as Json) : null;
  const geo = object.geo && typeof object.geo === "object" ? (object.geo as Json) : null;
  const number = (value: unknown) => {
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  };
  return {
    venue: text(object.name),
    address:
      text(address) ??
      [text(addressObject?.streetAddress), text(addressObject?.postalCode)]
        .filter(Boolean)
        .join(", ") ||
      null,
    city: text(addressObject?.addressLocality),
    lat: number(geo?.latitude),
    lng: number(geo?.longitude),
  };
}

function candidate(config: VenueConfig, event: Json) {
  const title = text(event.name);
  const startsAt = iso(event.startDate);
  const url = text(event.url) ?? text(event["@id"]);
  if (!title || !startsAt || !url || !/^https?:\/\//.test(url)) return null;

  const location = addressOf(event.location);
  const offers = Array.isArray(event.offers) ? event.offers[0] : event.offers;
  const offer = offers && typeof offers === "object" ? (offers as Json) : null;
  const price = offer?.lowPrice ?? offer?.price;
  const priceNumber = price == null ? null : Number(price);

  return {
    source: config.source,
    sourceEventId: text(event.identifier) ?? url,
    sourceUrl: url,
    title,
    description: text(event.description),
    startsAt,
    endsAt: iso(event.endDate, 23),
    timezone: CYPRUS_TZ,
    isAllDay: typeof event.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(event.startDate),
    venueName: location.venue ?? config.defaultVenue,
    address: location.address,
    city: location.city ?? "Limassol",
    latitude: location.lat,
    longitude: location.lng,
    category: normalizeExternalCategory(
      [text(event.eventAttendanceMode), text(event.genre), config.defaultVenue],
      title,
    ),
    imageUrl: Array.isArray(event.image) ? text(event.image[0]) : text(event.image),
    priceMin: Number.isFinite(priceNumber) ? priceNumber : null,
    priceMax: offer?.highPrice != null && Number.isFinite(Number(offer.highPrice)) ? Number(offer.highPrice) : null,
    currency: text(offer?.priceCurrency),
    isFree: Number.isFinite(priceNumber) ? priceNumber === 0 : null,
    sourceUpdatedAt: iso(event.dateModified),
    cancelled: text(event.eventStatus)?.toLowerCase().includes("cancel"),
  };
}

function adapter(config: VenueConfig): ExternalEventAdapter {
  return {
    source: config.source,
    async run(): Promise<AdapterResult> {
      try {
        const html = await fetchText(config.url);
        const rows = parseEventJsonLd(html);
        const candidates = rows.flatMap((row) => {
          const value = candidate(config, row);
          return value ? [value] : [];
        });
        return {
          source: config.source,
          candidates,
          skipped: rows.length - candidates.length,
          ...(rows.length === 0 ? { error: "skipped: no Event JSON-LD found" } : {}),
        };
      } catch (error) {
        return {
          source: config.source,
          candidates: [],
          skipped: 0,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  };
}

export const venueCalendarAdapters = configs.map(adapter);
