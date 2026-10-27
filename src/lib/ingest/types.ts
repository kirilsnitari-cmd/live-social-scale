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
export const EXTERNAL_SOURCES = [
  "limassol_marina",
  "kesh_limassol",
  "limassol_agora",
  "limassol_municipality",
  "ayia_napa_municipality",
  "visit_cyprus",
  "ticketmaster",
  "etko",
  "city_of_dreams",
  "pattihio",
  "rialto",
  "soldout_tickets",
  "cyprus_sailing",
  "kudago",
] as const;

export type ExternalSource = (typeof EXTERNAL_SOURCES)[number];

/**
 * Venue/organiser first (they own the truth about their own programme), then
 * municipality and tourism board, then ticketing aggregators.
 */
export const SOURCE_AUTHORITY: Record<ExternalSource, number> = {
  limassol_marina: 6,
  kesh_limassol: 5,
  limassol_agora: 4,
  limassol_municipality: 3,
  ayia_napa_municipality: 3,
  visit_cyprus: 2,
  ticketmaster: 1,
  etko: 7,
  city_of_dreams: 7,
  pattihio: 7,
  rialto: 7,
  soldout_tickets: 2,
  cyprus_sailing: 7,
  kudago: 2,
};

/** Human attribution shown on cards and detail views ("Source: …"). */
export const SOURCE_LABEL: Record<ExternalSource, string> = {
  limassol_marina: "Limassol Marina",
  kesh_limassol: "Kesh Limassol",
  limassol_agora: "Limassol AGORA",
  limassol_municipality: "Limassol Municipality",
  ayia_napa_municipality: "Ayia Napa Municipality",
  visit_cyprus: "Visit Cyprus",
  ticketmaster: "Ticketmaster",
  etko: "ETKO",
  city_of_dreams: "City of Dreams Mediterranean",
  pattihio: "Pattihio Theatre",
  rialto: "Rialto Theatre",
  soldout_tickets: "SoldOut Tickets",
  cyprus_sailing: "Cyprus International Sailing Club",
  kudago: "KudaGo",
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
  /** Original provider identity when sourceEventId encodes listing + occurrence. */
  nativeSourceEventId?: string;
  sourceOccurrenceId?: string | null;
  /** Snapshot observation time; prevents replay of an older collected schedule. */
  observedAt?: string;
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
  /** False for truncated or invalid snapshots; never authorize retirement. */
  complete?: boolean;
  /** Present when the adapter could not fetch/parse at all. */
  error?: string;
};

export type ExternalEventAdapter = {
  source: ExternalSource;
  /** Adapters must never throw: a broken source returns `error` instead. */
  run: (window: { fromIso: string; toIso: string }) => Promise<AdapterResult>;
};
