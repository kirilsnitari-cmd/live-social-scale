/**
 * External events ingestion — the shared contract.
 *
 * Every source has its own quirks (RSS with day-precision dates, a WordPress
 * events API, a ticketing API). None of that leaks past its adapter: the
 * pipeline only ever sees `ExternalEventCandidate`.
 *
 * These are plain types, safe to import from client code (the source registry
 * is used for attribution labels in the UI).
 */

/** Stable source ids. Also the authority order for cross-source dedupe. */
export const EXTERNAL_SOURCES = ["limassol_municipality", "visit_cyprus", "ticketmaster"] as const;

export type ExternalSource = (typeof EXTERNAL_SOURCES)[number];

/** Official organiser first, tourism board next, ticketing provider last. */
export const SOURCE_AUTHORITY: Record<ExternalSource, number> = {
  limassol_municipality: 3,
  visit_cyprus: 2,
  ticketmaster: 1,
};

/** Human attribution shown on cards and detail views ("Source: …"). */
export const SOURCE_LABEL: Record<ExternalSource, string> = {
  limassol_municipality: "Limassol Municipality",
  visit_cyprus: "Visit Cyprus",
  ticketmaster: "Ticketmaster",
};

/** Cyprus event times are always local wall-clock in this zone. */
export const CYPRUS_TZ = "Europe/Nicosia";

/**
 * Normalized shape every adapter must produce. `startsAt`/`endsAt` are already
 * canonical UTC instants derived from the source's local wall-clock time.
 */
export type ExternalEventCandidate = {
  source: ExternalSource;
  sourceEventId: string;
  sourceUrl: string;
  title: string;
  description: string | null;
  /** ISO UTC instant. */
  startsAt: string;
  /** ISO UTC instant, or null when the source gives no end. */
  endsAt: string | null;
  timezone: string;
  /** Source only gave a date, no wall-clock time. */
  isAllDay: boolean;
  venueName: string | null;
  address: string | null
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Normalized LiveSocial category id (see `config/externalCategories`). */
  category: string;
  imageUrl: string | null;
  priceMin: number | null;
  priceMax: number | null;
  currency: string | null;
  isFree: boolean | null;
  sourceUpdatedAt: string | null;
  /** Source-declared cancellation, when the source says so explicitly. */
  cancelled?: boolean;
};

export type AdapterResult = {
  source: ExternalSource;
  candidates: ExternalEventCandidate[];
  /** Rows the adapter itself refused (broken structure, missing title/date). */
  skipped: number;
  /** Present when the adapter could not fetch/parse at all. */
  error?: string;
};

export type ExternalEventAdapter = {
  source: ExternalSource;
  /** Adapters must never throw: a broken source returns `error` instead. */
  run: (window: { fromIso: string; toIso: string }) => Promise<AdapterResult>;
};
