/**
 * Limassol Municipality — official public events RSS.
 *
 * The site exposes `https://www.limassol.org.cy/events-feed` (a legitimate,
 * publicly advertised feed). Items carry day-precision `from`/`to` dates in
 * DD/MM/YYYY, a Greek title, an optional `loc_title` venue and an `admission`
 * field ("Free entrance" / price text). No HTML scraping, no anti-bot bypass.
 */
import { fetchText } from "../fetch.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter } from "../types";
import { parseSourceLocalDate } from "../normalize.server";

const FEED_URL = "https://www.limassol.org.cy/events-feed";

function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function stripTags(value: string): string {
  return decodeEntities(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function tag(item: string, name: string): string | null {
  const match = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(item);
  return match ? decodeEntities(match[1]).trim() : null;
}

export function parseMunicipalityFeed(xml: string) {
  const items = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  return items.map((item) => ({
    title: tag(item, "title"),
    link: tag(item, "link"),
    guid: tag(item, "guid"),
    description: tag(item, "description"),
    from: tag(item, "from"),
    to: tag(item, "to"),
    location: tag(item, "loc_title"),
    admission: tag(item, "admission"),
    image: tag(item, "image"),
    pubDate: tag(item, "pubDate"),
  }));
}

function safeIso(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const FREE_HINTS = ["free", "δωρεάν", "ελεύθερη", "χωρίς"];

export const limassolMunicipalityAdapter: ExternalEventAdapter = {
  source: "limassol_municipality",
  async run(window): Promise<AdapterResult> {
    try {
      const xml = await fetchText(FEED_URL);
      const rows = parseMunicipalityFeed(xml);
      let skipped = 0;
      const candidates = rows.flatMap((row) => {
        const title = row.title ? stripTags(row.title) : "";
        const url = row.link?.trim() ?? "";
        const startsAt = row.from ? parseSourceLocalDate(row.from, 9, 0) : null;
        if (!title || !url || !startsAt) {
          skipped += 1;
          return [];
        }
        // Day-precision feed: an all-day event ends at 23:00 local on `to`.
        const endsAt = row.to ? parseSourceLocalDate(row.to, 23, 0) : null;
        const admission = row.admission?.toLowerCase() ?? "";
        const isFree = admission
          ? FREE_HINTS.some((hint) => admission.includes(hint))
            ? true
            : null
          : null;

        return [
          {
            source: "limassol_municipality" as const,
            sourceEventId: (row.guid || url).slice(0, 200),
            sourceUrl: url,
            title,
            description: row.description ? stripTags(row.description).slice(0, 2000) : null,
            startsAt,
            endsAt,
            timezone: CYPRUS_TZ,
            isAllDay: true,
            venueName: row.location ? stripTags(row.location) || null : null,
            address: null,
            city: "Limassol",
            latitude: null,
            longitude: null,
            category: normalizeExternalCategory([row.description ?? null], title),
            imageUrl: row.image?.startsWith("http") ? row.image : null,
            priceMin: null,
            priceMax: null,
            currency: null,
            isFree,
            // Feed dates are hand-authored: never let one bad string kill the run.
            sourceUpdatedAt: safeIso(row.pubDate),
          },
        ];
      });
      void window;
      return { source: "limassol_municipality", candidates, skipped };
    } catch (error) {
      return {
        source: "limassol_municipality",
        candidates: [],
        skipped: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
