/**
 * Visit Cyprus — official tourism board calendar.
 *
 * The site runs The Events Calendar, whose public REST API
 * (`/wp-json/tribe/events/v1/events`) is the documented, machine-readable way
 * to read the same listing a visitor sees. Dates are local wall-clock with an
 * explicit `timezone`; venue city/address are present, coordinates usually not.
 * Island-wide, so supported-city classification happens in the pipeline.
 */
import { fetchJson, delay } from "../fetch.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter } from "../types";
import { parseSourceLocalDateTime } from "../normalize.server";

const API = "https://www.visitcyprus.com/wp-json/tribe/events/v1/events";
const PER_PAGE = 50;
const MAX_PAGES = 8;

type TribeEvent = {
  id?: number;
  url?: string;
  title?: string;
  description?: string;
  excerpt?: string;
  start_date?: string;
  end_date?: string;
  timezone?: string;
  all_day?: boolean;
  modified?: string;
  cost?: string;
  cost_details?: { currency_symbol?: string; values?: (string | number)[] };
  image?: { url?: string } | false;
  venue?: {
    venue?: string;
    address?: string;
    city?: string;
    province?: string;
    geo_lat?: number | string;
    geo_lng?: number | string;
  };
  categories?: { name?: string }[];
};

function stripHtml(value: string | undefined): string | null {
  if (!value) return null;
  const text = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;/g, "–")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text.slice(0, 2000) : null;
}

function numberOrNull(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number.parseFloat(value) : (value as number);
  return typeof parsed === "number" && Number.isFinite(parsed) && parsed !== 0 ? parsed : null;
}

export function toCandidate(event: TribeEvent) {
  const title = stripHtml(event.title);
  const url = event.url?.trim();
  const timezone = event.timezone && event.timezone.includes("/") ? event.timezone : CYPRUS_TZ;
  const startsAt = event.start_date ? parseSourceLocalDateTime(event.start_date, timezone) : null;
  if (!title || !url || !startsAt || !event.id) return null;

  const prices = (event.cost_details?.values ?? [])
    .map((value) => Number.parseFloat(String(value)))
    .filter((value) => Number.isFinite(value));
  const isFree =
    prices.length && prices.every((value) => value === 0)
      ? true
      : prices.length
        ? false
        : /free|δωρεάν/i.test(event.cost ?? "")
          ? true
          : null;

  return {
    source: "visit_cyprus" as const,
    sourceEventId: String(event.id),
    sourceUrl: url,
    title,
    description: stripHtml(event.description ?? event.excerpt),
    startsAt,
    endsAt: event.end_date ? parseSourceLocalDateTime(event.end_date, timezone) : null,
    timezone,
    isAllDay: Boolean(event.all_day),
    venueName: stripHtml(event.venue?.venue),
    address: stripHtml(event.venue?.address),
    city: stripHtml(event.venue?.city) ?? stripHtml(event.venue?.province),
    latitude: numberOrNull(event.venue?.geo_lat),
    longitude: numberOrNull(event.venue?.geo_lng),
    category: normalizeExternalCategory(
      (event.categories ?? []).map((category) => category.name ?? null),
      title,
    ),
    imageUrl: event.image && typeof event.image === "object" ? (event.image.url ?? null) : null,
    priceMin: prices.length ? Math.min(...prices) : null,
    priceMax: prices.length ? Math.max(...prices) : null,
    currency: event.cost_details?.currency_symbol === "€" ? "EUR" : null,
    isFree,
    sourceUpdatedAt: event.modified ? parseSourceLocalDateTime(event.modified, timezone) : null,
  };
}

export const visitCyprusAdapter: ExternalEventAdapter = {
  source: "visit_cyprus",
  async run(window): Promise<AdapterResult> {
    const candidates: AdapterResult["candidates"] = [];
    let skipped = 0;
    try {
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const url =
          `${API}?per_page=${PER_PAGE}&page=${page}` +
          `&start_date=${window.fromIso.slice(0, 10)}&end_date=${window.toIso.slice(0, 10)}`;
        const json = await fetchJson<{ events?: TribeEvent[]; next_rest_url?: string }>(url);
        const events = json.events ?? [];
        for (const event of events) {
          const candidate = toCandidate(event);
          if (candidate) candidates.push(candidate);
          else skipped += 1;
        }
        if (!json.next_rest_url || events.length < PER_PAGE) break;
        await delay(400);
      }
      return { source: "visit_cyprus", candidates, skipped };
    } catch (error) {
      return {
        source: "visit_cyprus",
        candidates,
        skipped,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
