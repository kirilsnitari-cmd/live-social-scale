/**
 * Limassol AGORA — venue event listing (Wix Events).
 *
 * https://www.limassolagora.com/event-list is public and robots-allowed. The
 * list page gives one link per event; the event page carries the authoritative
 * "Time & Location" block ("Sep 08, 2026, 4:30 PM – 6:30 PM") plus, for
 * recurring activities, an explicit "Other dates" list.
 *
 * Recurring handling: each *explicitly listed* occurrence becomes its own
 * candidate (bounded by MAX_OCCURRENCES and the import horizon). Nothing is
 * extrapolated — no weekly rule is ever expanded into future dates the source
 * does not state.
 */
import { fetchText, delay } from "../fetch.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter } from "../types";
import { zonedWallClockToUtc } from "../normalize.server";
import { cleanTitle, clockMinutes, hookText, monthNumber, textOf } from "../html.server";
import { verifiedVenue } from "../venues.server";

const LIST_URL = "https://www.limassolagora.com/event-list";
const MAX_EVENTS = 12;
const MAX_OCCURRENCES = 8;

export function parseAgoraList(html: string): string[] {
  const urls = new Set<string>();
  const pattern = /href="(https:\/\/www\.limassolagora\.com\/event-details\/[a-zA-Z0-9\-_%]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    urls.add(match[1]);
    if (urls.size >= MAX_EVENTS) break;
  }
  return [...urls];
}

export type AgoraOccurrence = { month: number; day: number; year: number; minutes: number | null };

export type AgoraDetail = {
  title: string;
  description: string | null;
  venueName: string | null;
  address: string | null;
  start: AgoraOccurrence;
  endMinutes: number | null;
  occurrences: AgoraOccurrence[];
};

/** "Sep 08, 2026, 4:30 PM – 6:30 PM" */
function parseFullDate(value: string): { start: AgoraOccurrence; endMinutes: number | null } | null {
  const match = /([A-Za-z]{3,})\s+(\d{1,2}),\s*(\d{4})(?:,\s*([\d:]+\s*(?:AM|PM)?))?\s*(?:[–\-—]\s*([\d:]+\s*(?:AM|PM)?))?/i.exec(
    value,
  );
  const month = monthNumber(match?.[1]);
  if (!match || !month) return null;
  return {
    start: { month, day: Number(match[2]), year: Number(match[3]), minutes: clockMinutes(match[4]) },
    endMinutes: clockMinutes(match[5]),
  };
}

/** "Tue, Sep 15, 4:30 PM" — year inferred from the primary occurrence. */
function parseOccurrence(value: string, base: AgoraOccurrence): AgoraOccurrence | null {
  const match = /([A-Za-z]{3,})\s+(\d{1,2})(?:,\s*([\d:]+\s*(?:AM|PM)?))?/i.exec(
    value.replace(/^[A-Za-z]{3},\s*/, ""),
  );
  const month = monthNumber(match?.[1]);
  if (!match || !month) return null;
  const day = Number(match[2]);
  if (!day || day > 31) return null;
  const year = month < base.month ? base.year + 1 : base.year;
  return { month, day, year, minutes: clockMinutes(match[3]) ?? base.minutes };
}

export function parseAgoraDetail(html: string): AgoraDetail | null {
  const title = cleanTitle(hookText(html, "event-title"));
  const dateText = hookText(html, "event-full-date");
  const parsed = dateText ? parseFullDate(dateText) : null;
  if (!title || !parsed) return null;

  const locationText = hookText(html, "event-full-location");
  const known = verifiedVenue(locationText?.split(",")[0]?.trim() ?? null);
  const occurrences: AgoraOccurrence[] = [];
  const block = /data-hook="upcoming-occurrences"([\s\S]{0,4000})/.exec(html)?.[1] ?? "";
  const spans = block.match(/<span[^>]*>[^<]{4,60}<\/span>/g) ?? [];
  for (const span of spans) {
    const occurrence = parseOccurrence(textOf(span) ?? "", parsed.start);
    if (occurrence) occurrences.push(occurrence);
    if (occurrences.length >= MAX_OCCURRENCES) break;
  }

  return {
    title,
    description: hookText(html, "event-description")?.slice(0, 2000) ?? null,
    venueName: known?.name ?? locationText?.split(",")[0]?.trim() ?? null,
    address: known?.address ?? locationText ?? null,
    start: parsed.start,
    endMinutes: parsed.endMinutes,
    occurrences,
  };
}

function isoOf(occurrence: AgoraOccurrence, fallbackMinutes: number | null): string {
  const minutes = occurrence.minutes ?? fallbackMinutes ?? 0;
  return zonedWallClockToUtc(
    {
      year: occurrence.year,
      month: occurrence.month,
      day: occurrence.day,
      hour: Math.floor(minutes / 60),
      minute: minutes % 60,
    },
    CYPRUS_TZ,
  ).toISOString();
}

export function agoraCandidates(detail: AgoraDetail, url: string) {
  const slug = url.split("/event-details/")[1] ?? url;
  const venue = verifiedVenue(detail.venueName);
  const all = [detail.start, ...detail.occurrences];

  return all.map((occurrence) => {
    const startsAt = isoOf(occurrence, detail.start.minutes);
    const durationMinutes =
      detail.endMinutes != null && detail.start.minutes != null
        ? detail.endMinutes - detail.start.minutes
        : null;
    const endsAt =
      durationMinutes && durationMinutes > 0
        ? new Date(new Date(startsAt).getTime() + durationMinutes * 60_000).toISOString()
        : null;

    return {
      source: "limassol_agora" as const,
      // One row per real occurrence, so a weekly class is never one eternal marker.
      sourceEventId: `${slug}@${startsAt.slice(0, 16)}`.slice(0, 200),
      sourceUrl: url,
      title: detail.title,
      description: detail.description,
      startsAt,
      endsAt,
      timezone: CYPRUS_TZ,
      isAllDay: occurrence.minutes == null && detail.start.minutes == null,
      venueName: detail.venueName,
      address: detail.address,
      city: "Limassol",
      latitude: venue?.lat ?? null,
      longitude: venue?.lng ?? null,
      category: normalizeExternalCategory([null], detail.title),
      // Wix media has no documented reuse licence: category artwork instead.
      imageUrl: null,
      priceMin: null,
      priceMax: null,
      currency: null,
      isFree: null,
      sourceUpdatedAt: null,
    };
  });
}

export const limassolAgoraAdapter: ExternalEventAdapter = {
  source: "limassol_agora",
  async run(window): Promise<AdapterResult> {
    const candidates: AdapterResult["candidates"] = [];
    let skipped = 0;
    try {
      const list = await fetchText(LIST_URL);
      const urls = parseAgoraList(list);
      for (const url of urls) {
        await delay(400);
        try {
          const detail = parseAgoraDetail(await fetchText(url));
          if (!detail) {
            skipped += 1;
            continue;
          }
          for (const candidate of agoraCandidates(detail, url)) {
            // Horizon guard: never store occurrences outside the import window.
            if (candidate.startsAt > window.toIso) {
              skipped += 1;
              continue;
            }
            candidates.push(candidate);
          }
        } catch {
          skipped += 1;
        }
      }
      return { source: "limassol_agora", candidates, skipped };
    } catch (error) {
      return {
        source: "limassol_agora",
        candidates,
        skipped,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
