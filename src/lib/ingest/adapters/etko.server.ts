/**
 * ETKO (Limassol) — public events listing plus per-event pages.
 *
 * The listing page renders links only; each public event page carries a
 * schema.org Event block, which is the stable machine-readable source. This
 * adapter therefore walks the listing, then reads a bounded number of event
 * pages. Isolated on purpose: an ETKO redesign cannot affect other sources.
 */
import { delay, fetchText } from "../fetch.server";
import { candidate, parseEventJsonLd } from "./venue-calendars.server";
import type { AdapterResult, ExternalEventAdapter, ExternalEventCandidate } from "../types";

const ORIGIN = "https://etkocyprus.com";
const LIST_URL = `${ORIGIN}/events`;
const MAX_EVENT_PAGES = 20;

/** Pure parser: public event page links from the listing markup. */
export function parseEtkoEventLinks(html: string): string[] {
  const links = new Set<string>();
  for (const match of html.matchAll(/href="((?:https:\/\/etkocyprus\.com)?\/events\/[^"#?]+)"/g)) {
    const href = match[1].startsWith("http") ? match[1] : `${ORIGIN}${match[1]}`;
    if (href !== LIST_URL) links.add(href);
  }
  return [...links].slice(0, MAX_EVENT_PAGES);
}

export const etkoAdapter: ExternalEventAdapter = {
  source: "etko",
  async run(): Promise<AdapterResult> {
    try {
      const list = await fetchText(LIST_URL);
      const links = parseEtkoEventLinks(list);
      if (!links.length) {
        return {
          source: "etko",
          candidates: [],
          skipped: 0,
          error: "incomplete: no public event links found on the events page",
        };
      }

      const candidates: ExternalEventCandidate[] = [];
      let skipped = 0;
      for (const link of links) {
        try {
          const page = await fetchText(link);
          const events = parseEventJsonLd(page);
          const mapped = events.flatMap((event) => {
            const value = candidate(
              { source: "etko", url: link, defaultVenue: "ETKO" },
              event,
            );
            return value ? [value as ExternalEventCandidate] : [];
          });
          if (!mapped.length) skipped += 1;
          candidates.push(...mapped);
        } catch {
          skipped += 1;
        }
        await delay(400);
      }
      return { source: "etko", candidates, skipped };
    } catch (error) {
      return {
        source: "etko",
        candidates: [],
        skipped: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};
