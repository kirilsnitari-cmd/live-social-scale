/**
 * Kesh Limassol — nightlife organiser event archive (WordPress).
 *
 * https://www.keshlimassol.com/events is public, robots-allowed and
 * server-rendered: each upcoming entry carries a date badge ("SEP 4, 2026"), an
 * "Upcoming" label, a title link and a TIME field ("7PM – 23:55PM").
 *
 * Only entries the site itself labels upcoming are read; the `?past=1` archive
 * is never requested. Venue is taken from the source's own "📍 …" line and
 * never inferred, so coordinates only appear when that venue is one of the
 * independently verified ones.
 */
import { fetchText } from "../fetch.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter } from "../types";
import { zonedWallClockToUtc } from "../normalize.server";
import { cleanTitle, clockMinutes, monthNumber, textOf } from "../html.server";
import { verifiedVenue } from "../venues.server";

const LIST_URL = "https://www.keshlimassol.com/events";
const MAX_ITEMS = 30;

export type KeshRow = {
  url: string;
  title: string;
  day: number;
  month: number;
  year: number;
  startMinutes: number | null;
  endMinutes: number | null;
  description: string | null;
  venueName: string | null;
};

/** Reads the "📍 <venue>" line the organiser writes in its own description. */
export function keshVenueFromDescription(description: string | null): string | null {
  if (!description) return null;
  const match = /📍\s*([^📅🕖🕗🎧|]{2,60})/u.exec(description);
  const name = match?.[1]?.replace(/[\s.,–-]+$/, "").trim();
  return name && name.length > 2 ? name : null;
}

export function parseKeshList(html: string): { rows: KeshRow[]; skipped: number } {
  const rows: KeshRow[] = [];
  let skipped = 0;

  const blocks = html.split(/<div class="ev-meta/).slice(1);
  for (const block of blocks) {
    if (rows.length >= MAX_ITEMS) break;
    const meta = textOf(block.slice(0, block.indexOf("</div>")));
    // Trust the site's own lifecycle label; the publish gate re-checks dates.
    if (!meta || !/upcoming/i.test(meta)) {
      skipped += 1;
      continue;
    }
    const date = /([A-Za-z]{3,})\s+(\d{1,2}),\s*(\d{4})/.exec(meta);
    const month = monthNumber(date?.[1]);
    const anchor = /<h3 class="ev-title[^"]*">\s*<a[^>]*href="(https:\/\/www\.keshlimassol\.com\/event\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/.exec(
      block,
    );
    const title = cleanTitle(anchor?.[2] ?? null);
    if (!date || !month || !anchor || !title) {
      skipped += 1;
      continue;
    }

    const description = textOf(
      /<p class="event-desc">([\s\S]*?)<div class="event-time/.exec(block)?.[1] ??
        /<p class="event-desc">([\s\S]*?)<\/p>/.exec(block)?.[1] ??
        null,
    );
    const timeField = /<strong>TIME<\/strong>\s*<span>([^<]*)<\/span>/i.exec(block)?.[1] ?? null;
    const [fromText, toText] = (timeField ?? "").split(/[–\-—]/);

    rows.push({
      url: anchor[1],
      title,
      day: Number(date[2]),
      month,
      year: Number(date[3]),
      startMinutes: clockMinutes(fromText),
      endMinutes: clockMinutes(toText),
      description: description?.slice(0, 2000) ?? null,
      venueName: keshVenueFromDescription(description),
    });
  }
  return { rows, skipped };
}

export function keshCandidate(row: KeshRow) {
  const minutes = row.startMinutes ?? 0;
  const startsAt = zonedWallClockToUtc(
    {
      year: row.year,
      month: row.month,
      day: row.day,
      hour: Math.floor(minutes / 60),
      minute: minutes % 60,
    },
    CYPRUS_TZ,
  ).toISOString();
  const endsAt =
    row.endMinutes != null && row.startMinutes != null && row.endMinutes > row.startMinutes
      ? new Date(new Date(startsAt).getTime() + (row.endMinutes - row.startMinutes) * 60_000).toISOString()
      : null;
  const venue = verifiedVenue(row.venueName);

  return {
    source: "kesh_limassol" as const,
    sourceEventId: row.url.replace(/^https:\/\/www\.keshlimassol\.com\/event\//, "").replace(/\/$/, "").slice(0, 200),
    sourceUrl: row.url,
    title: row.title,
    description: row.description,
    startsAt,
    endsAt,
    timezone: CYPRUS_TZ,
    isAllDay: row.startMinutes == null,
    venueName: venue?.name ?? row.venueName,
    address: venue?.address ?? null,
    city: "Limassol",
    // Unverified venues stay unpinned rather than guessing a marker.
    latitude: venue?.lat ?? null,
    longitude: venue?.lng ?? null,
    category: normalizeExternalCategory(["nightlife", row.description], row.title),
    imageUrl: null,
    priceMin: null,
    priceMax: null,
    currency: null,
    isFree: null,
    sourceUpdatedAt: null,
  };
}

export const keshLimassolAdapter: ExternalEventAdapter = {
  source: "kesh_limassol",
  async run(window): Promise<AdapterResult> {
    try {
      const html = await fetchText(LIST_URL);
      const { rows, skipped } = parseKeshList(html);
      void window;
      return { source: "kesh_limassol", candidates: rows.map(keshCandidate), skipped };
    } catch (error) {
      return {
        source: "kesh_limassol",
        candidates: [],
        skipped: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
