/**
 * Official Ayia Napa Municipality public event calendar.
 *
 * The listing is server-rendered and exposes title, status, date/time, location,
 * image and a stable detail URL. Monthly PDF digest cards are deliberately
 * skipped because they aggregate many events and would create duplicate pins.
 */
import { normalizeExternalCategory } from "@/config/externalCategories";
import { fetchText } from "../fetch.server";
import { textOf } from "../html.server";
import { parseSourceLocalDateTime } from "../normalize.server";
import {
  CYPRUS_TZ,
  type AdapterResult,
  type ExternalEventAdapter,
  type ExternalEventCandidate,
} from "../types";

const ORIGIN = "https://www.agianapa.org.cy";
const LIST_URL = `${ORIGIN}/en/information/events`;

function absolute(href: string): string | null {
  if (href.startsWith("/")) return `${ORIGIN}${href}`;
  return href.startsWith(`${ORIGIN}/`) ? href : null;
}

function field(plain: string, label: string): string | null {
  const match = new RegExp(`${label}:\\s*(.+?)(?=\\s+(?:Category|Date|Start|End|Location):|\\s+Read More|$)`, "i").exec(plain);
  return match?.[1]?.trim() || null;
}

function cityForVenue(venue: string): "Ayia Napa" | "Famagusta" {
  return /sotira|liopetri|paralimni|deryneia|protaras/i.test(venue) ? "Famagusta" : "Ayia Napa";
}

export function parseAyiaNapaCards(html: string): {
  candidates: ExternalEventCandidate[];
  skipped: number;
} {
  const cards = html.split(/class="uk-card uk-card-default uk-card-small uk-card-body uk-padding-small"/).slice(1);
  const candidates: ExternalEventCandidate[] = [];
  const seen = new Set<string>();
  let skipped = 0;

  for (const raw of cards) {
    const card = raw.slice(0, 20_000);
    const plain = textOf(card) ?? "";
    const title = textOf(/<h3[^>]*>([\s\S]{0,500}?)<\/h3>/i.exec(card)?.[1] ?? null);
    const href = /href="([^"]*\/information\/events\/event\/[^"]+)"/i.exec(card)?.[1];
    const sourceUrl = href ? absolute(href) : null;
    const sourceEventId = href ? /\/event\/(\d+)/i.exec(href)?.[1] : null;

    if (
      !title ||
      !sourceUrl ||
      !sourceEventId ||
      /\bexpired\b/i.test(plain) ||
      /^monthly events\b/i.test(title)
    ) {
      skipped += 1;
      continue;
    }

    const startRaw = field(plain, "(?:Date|Start)");
    const startMatch = startRaw ? /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}:\d{2}))?/.exec(startRaw) : null;
    const venueName = field(plain, "Location");
    if (!startMatch || !venueName) {
      skipped += 1;
      continue;
    }

    const startsAt = parseSourceLocalDateTime(
      `${startMatch[3]}-${startMatch[2].padStart(2, "0")}-${startMatch[1].padStart(2, "0")} ${startMatch[4] ?? "09:00"}`,
    );
    if (!startsAt || seen.has(sourceEventId)) {
      skipped += 1;
      continue;
    }
    seen.add(sourceEventId);

    const endRaw = field(plain, "End");
    const endMatch = endRaw ? /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}:\d{2}))?/.exec(endRaw) : null;
    const endsAt = endMatch
      ? parseSourceLocalDateTime(
          `${endMatch[3]}-${endMatch[2].padStart(2, "0")}-${endMatch[1].padStart(2, "0")} ${endMatch[4] ?? "23:59"}`,
        )
      : null;
    const category = field(plain, "Category");
    const imageUrl = /<img[^>]+src="([^"]+)"/i.exec(card)?.[1] ?? null;
    const body = plain
      .replace(title, "")
      .replace(/\b(?:Later|Pending)\b/i, "")
      .split(/\s+Category:/i)[0]
      .trim();

    candidates.push({
      source: "ayia_napa_municipality",
      sourceEventId,
      sourceUrl,
      title,
      description: body ? body.slice(0, 2000) : null,
      startsAt,
      endsAt,
      timezone: CYPRUS_TZ,
      isAllDay: !startMatch[4],
      venueName,
      address: venueName,
      city: cityForVenue(venueName),
      latitude: null,
      longitude: null,
      category: normalizeExternalCategory([category, venueName], title),
      imageUrl: imageUrl && /^https:\/\//.test(imageUrl) ? imageUrl : null,
      priceMin: null,
      priceMax: null,
      currency: null,
      isFree: null,
      sourceUpdatedAt: null,
    });
  }

  return { candidates, skipped };
}

export const ayiaNapaMunicipalityAdapter: ExternalEventAdapter = {
  source: "ayia_napa_municipality",
  async run(): Promise<AdapterResult> {
    try {
      const html = await fetchText(LIST_URL);
      const result = parseAyiaNapaCards(html);
      return {
        source: "ayia_napa_municipality",
        ...result,
        ...(result.candidates.length === 0
          ? { error: "skipped: no upcoming municipal event cards found" }
          : {}),
      };
    } catch (error) {
      return {
        source: "ayia_napa_municipality",
        candidates: [],
        skipped: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
