/**
 * Limassol Marina — official venue "What's On" listing.
 *
 * https://www.limassolmarina.com/whats-on is a public, robots-allowed page that
 * groups upcoming events in month sections ("September 2026") with a day badge
 * per card. Only the upcoming month sections are read: everything after the
 * "Past Events" anchor is ignored, so no archive crawling happens.
 *
 * The listing gives day precision, never a wall-clock time — so rows are marked
 * all-day rather than pretending to know a start hour. Venue is always the
 * marina itself, whose coordinates are verified in `venues.server`.
 */
import { fetchText } from "../fetch.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter } from "../types";
import { zonedWallClockToUtc } from "../normalize.server";
import { cleanTitle, monthNumber, textOf } from "../html.server";
import { verifiedVenue } from "../venues.server";

const LIST_URL = "https://www.limassolmarina.com/whats-on";
const ORIGIN = "https://www.limassolmarina.com";
const MAX_ITEMS = 60;

export type MarinaRow = {
  path: string;
  title: string;
  day: number;
  month: number;
  year: number;
  summary: string | null;
  tag: string | null;
};

/** Parses only the upcoming month sections of the What's On page. */
export function parseMarinaWhatsOn(html: string): { rows: MarinaRow[]; skipped: number } {
  const pastIndex = html.indexOf('id="past_events"');
  const upcoming = pastIndex === -1 ? html : html.slice(0, pastIndex);

  const rows: MarinaRow[] = [];
  let skipped = 0;

  const sections = upcoming.split(/<div class="monthItem"/).slice(1);
  for (const section of sections) {
    const heading = /<h2 class="headingL">\s*([A-Za-z]+)\s+(\d{4})/.exec(section);
    const sectionMonth = monthNumber(heading?.[1]);
    const sectionYear = heading ? Number(heading[2]) : null;
    if (!sectionMonth || !sectionYear) {
      skipped += 1;
      continue;
    }

    const items = section.split(/swiper-slide eventItem/).slice(1);
    for (const item of items) {
      if (rows.length >= MAX_ITEMS) break;
      const path = /<a href="(\/event\/[^"#?]+)"/.exec(item)?.[1] ?? null;
      const title = cleanTitle(
        /<h3 class="title">\s*<a[^>]*>([\s\S]*?)<\/a>/.exec(item)?.[1] ?? null,
      );
      const day = Number(/<div class="date">\s*<h3>\s*(\d{1,2})/.exec(item)?.[1] ?? "0");
      const badgeMonth = monthNumber(/<div class="date">[\s\S]*?<p>\s*([A-Za-z]{3,})/.exec(item)?.[1]);
      if (!path || !title || !day || day > 31) {
        skipped += 1;
        continue;
      }
      const month = badgeMonth ?? sectionMonth;
      // A December badge inside a January section means the next calendar year.
      const year = month < sectionMonth ? sectionYear + 1 : sectionYear;
      rows.push({
        path,
        title,
        day,
        month,
        year,
        summary: textOf(/<div class="eventSummary">([\s\S]*?)<\/div>/.exec(item)?.[1] ?? null),
        tag: textOf(/<div class="tag">([\s\S]*?)<\/div>/.exec(item)?.[1] ?? null),
      });
    }
  }
  return { rows, skipped };
}

export function marinaCandidate(row: MarinaRow) {
  const venue = verifiedVenue("limassol marina");
  const startsAt = zonedWallClockToUtc(
    { year: row.year, month: row.month, day: row.day, hour: 9, minute: 0 },
    CYPRUS_TZ,
  ).toISOString();
  const endsAt = zonedWallClockToUtc(
    { year: row.year, month: row.month, day: row.day, hour: 23, minute: 0 },
    CYPRUS_TZ,
  ).toISOString();

  return {
    source: "limassol_marina" as const,
    sourceEventId: row.path.replace(/^\/event\//, "").slice(0, 200),
    sourceUrl: `${ORIGIN}${row.path}`,
    title: row.title,
    description: row.summary?.slice(0, 2000) ?? null,
    startsAt,
    endsAt,
    timezone: CYPRUS_TZ,
    // Listing is day precision only — no invented start hour.
    isAllDay: true,
    venueName: venue?.name ?? "Limassol Marina",
    address: venue?.address ?? null,
    city: "Limassol",
    latitude: venue?.lat ?? null,
    longitude: venue?.lng ?? null,
    category: normalizeExternalCategory([row.tag], row.title),
    // Venue photography carries no documented reuse terms: category artwork instead.
    imageUrl: null,
    priceMin: null,
    priceMax: null,
    currency: null,
    isFree: null,
    sourceUpdatedAt: null,
  };
}

export const limassolMarinaAdapter: ExternalEventAdapter = {
  source: "limassol_marina",
  async run(window): Promise<AdapterResult> {
    try {
      const html = await fetchText(LIST_URL);
      const { rows, skipped } = parseMarinaWhatsOn(html);
      void window;
      return {
        source: "limassol_marina",
        candidates: rows.map(marinaCandidate),
        skipped,
      };
    } catch (error) {
      return {
        source: "limassol_marina",
        candidates: [],
        skipped: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
