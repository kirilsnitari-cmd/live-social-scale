/**
 * City of Dreams Mediterranean — public "What's On" page.
 *
 * The site renders its programme server-side but publishes no Event JSON-LD, so
 * this adapter reads the public listing cards: title, date label, time label,
 * image and the public detail link. Parsing is isolated here — a redesign of
 * this one site cannot affect any other source, and an unreadable date is
 * dropped rather than guessed.
 */
import { fetchText } from "../fetch.server";
import { textOf } from "../html.server";
import { normalizeExternalCategory } from "@/config/externalCategories";
import { parseTimeRange, parseVisibleDate, toUtcIso } from "../dates.server";
import { CYPRUS_TZ, type AdapterResult, type ExternalEventAdapter, type ExternalEventCandidate } from "../types";

const ORIGIN = "https://www.cityofdreamsmed.com.cy";
const LIST_URL = `${ORIGIN}/en/whatson`;
const VENUE = "City of Dreams Mediterranean";

function absolute(href: string): string | null {
  if (/^https?:\/\//.test(href)) return href.startsWith(ORIGIN) ? href : null;
  if (href.startsWith("/")) return `${ORIGIN}${href}`;
  return null;
}

/** Pure parser, exercised by tests with a saved copy of the public markup. */
export function parseCityOfDreamsCards(html: string): ExternalEventCandidate[] {
  const cards = html.split(/class="booking-item"/).slice(1);
  const seen = new Set<string>();
  const candidates: ExternalEventCandidate[] = [];

  for (const card of cards) {
    const block = card.slice(0, 12_000);
    const title = textOf(/<h3[^>]*>([\s\S]{0,300}?)<\/h3>/i.exec(block)?.[1] ?? null);
    const labels = [...block.matchAll(/class="label[^"]*"[^>]*>([^<]{0,80})</gi)].map((match) =>
      textOf(match[1]),
    );
    const link = [...block.matchAll(/href="([^"]+)"/g)]
      .map((match) => absolute(match[1]))
      .find((value): value is string => Boolean(value));
    const dateLabel = labels.find((label) => parseVisibleDate(label));
    const date = parseVisibleDate(dateLabel);
    if (!title || !link || !date) continue;

    const time = labels.map((label) => parseTimeRange(label)).find(Boolean) ?? null;
    const startsAt = toUtcIso(date.start, time?.startMinutes ?? null);
    const endsAt =
      date.end || time?.endMinutes != null
        ? toUtcIso(date.end ?? date.start, time?.endMinutes ?? null, 23)
        : null;
    const sourceEventId = link.replace(`${ORIGIN}/`, "").slice(0, 200);
    if (seen.has(sourceEventId)) continue;
    seen.add(sourceEventId);

    const image = /<img[^>]+src="([^"]+)"/i.exec(block)?.[1] ?? null;
    const description = textOf(
      /class="cmsEditorLineClamp[^"]*"[^>]*>([\s\S]{0,600}?)</i.exec(block)?.[1] ?? null,
    );
    const category = textOf(/class="text"[^>]*>([^<]{0,60})</i.exec(block)?.[1] ?? null);

    candidates.push({
      source: "city_of_dreams",
      sourceEventId,
      sourceUrl: link,
      title,
      description,
      startsAt,
      endsAt,
      timezone: CYPRUS_TZ,
      isAllDay: !time,
      venueName: VENUE,
      address: "Zakaki, Limassol",
      city: "Limassol",
      latitude: null,
      longitude: null,
      category: normalizeExternalCategory([category, VENUE], title),
      imageUrl: image && /^https?:\/\//.test(image) ? image : null,
      priceMin: null,
      priceMax: null,
      currency: null,
      isFree: null,
      sourceUpdatedAt: null,
    });
  }
  return candidates;
}

export const cityOfDreamsAdapter: ExternalEventAdapter = {
  source: "city_of_dreams",
  async run(): Promise<AdapterResult> {
    try {
      const html = await fetchText(LIST_URL);
      const cardCount = html.split(/class="booking-item"/).length - 1;
      const candidates = parseCityOfDreamsCards(html);
      return {
        source: "city_of_dreams",
        candidates,
        skipped: Math.max(0, cardCount - candidates.length),
        ...(cardCount === 0
          ? { error: "incomplete: no public event cards found on the What's On page" }
          : {}),
      };
    } catch (error) {
      return {
        source: "city_of_dreams",
        candidates: [],
        skipped: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
