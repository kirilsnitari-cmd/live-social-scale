/**
 * Shared normalization rules for external event candidates.
 *
 * Three things live here because they must be identical for every source:
 *  - Cyprus wall-clock time → canonical UTC instants (never a silent shift).
 *  - the quality gate that decides whether a row may be published at all.
 *  - the fingerprint used for cross-source deduplication.
 */
import { CYPRUS_TZ, type ExternalEventCandidate } from "./types";

/* ------------------------------------------------------------------ time --- */

/** Offset (minutes) of a zone at a given UTC instant. */
function zoneOffsetMinutes(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return (asUtc - instant) / 60_000;
}

/**
 * Local wall-clock in `timeZone` → the UTC instant it denotes.
 * Two passes handle DST boundaries (EET/EEST in Cyprus).
 */
export function zonedWallClockToUtc(
  parts: { year: number; month: number; day: number; hour?: number; minute?: number },
  timeZone = CYPRUS_TZ,
): Date {
  const naive = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour ?? 0,
    parts.minute ?? 0,
    0,
  );
  let instant = naive - zoneOffsetMinutes(naive, timeZone) * 60_000;
  instant = naive - zoneOffsetMinutes(instant, timeZone) * 60_000;
  return new Date(instant);
}

/** "YYYY-MM-DD HH:mm:ss" (source-local) → UTC ISO string. */
export function parseSourceLocalDateTime(value: string, timeZone = CYPRUS_TZ): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  return zonedWallClockToUtc(
    { year: +y, month: +m, day: +d, hour: +hh, minute: +mm },
    timeZone,
  ).toISOString();
}

/** "DD/MM/YYYY" (source-local, day precision) → UTC ISO for that local time. */
export function parseSourceLocalDate(
  value: string,
  atHour = 0,
  atMinute = 0,
  timeZone = CYPRUS_TZ,
): string | null {
  const match = /^(\d{2})[/.](\d{2})[/.](\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  return zonedWallClockToUtc(
    { year: +y, month: +m, day: +d, hour: atHour, minute: atMinute },
    timeZone,
  ).toISOString();
}

/* --------------------------------------------------------------- quality --- */

const PLACEHOLDER_TITLES = [
  "event",
  "events",
  "calendar",
  "archive",
  "untitled",
  "test",
  "εκδηλώσεις",
];

export type RejectReason =
  | "no_title"
  | "placeholder_title"
  | "no_start"
  | "invalid_year"
  | "past"
  | "no_location"
  | "outside_window"
  | "outside_city";

/**
 * The publish gate: title, valid current/future start, source URL and enough
 * location text to identify the venue or city. A Map marker additionally needs
 * trusted coordinates — that is decided per row at query time, not here.
 */
export function rejectReason(
  candidate: ExternalEventCandidate,
  window: { fromIso: string; toIso: string },
): RejectReason | null {
  const title = candidate.title.trim();
  if (!title || title.length < 3) return "no_title";
  if (PLACEHOLDER_TITLES.includes(title.toLowerCase())) return "placeholder_title";
  if (!candidate.sourceUrl || !candidate.startsAt) return "no_start";

  const start = new Date(candidate.startsAt);
  if (Number.isNaN(start.getTime())) return "no_start";
  const year = start.getUTCFullYear();
  const nowYear = new Date().getUTCFullYear();
  if (year < nowYear - 1 || year > nowYear + 3) return "invalid_year";

  const end = candidate.endsAt ? new Date(candidate.endsAt) : null;
  const effectiveEnd = end && !Number.isNaN(end.getTime()) ? end : start;
  if (effectiveEnd.getTime() < new Date(window.fromIso).getTime()) return "past";
  if (start.getTime() > new Date(window.toIso).getTime()) return "outside_window";

  if (!candidate.venueName && !candidate.address && !candidate.city && candidate.latitude == null)
    return "no_location";
  return null;
}

/* ------------------------------------------------------------- dedupe ------ */

export function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Drops year numbers and edition prefixes so "24th X 2026" ≈ "X". */
export function titleKey(title: string): string {
  return normalizeText(title)
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/\b\d+(st|nd|rd|th|ος|ό|o)?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * Deterministic fingerprint: normalized title + start day + venue/city.
 * Same real-world event from two sources produces the same string; two
 * different events at the same venue never collide, because the title is part
 * of the key.
 */
export function fingerprintOf(candidate: ExternalEventCandidate): string {
  const place = normalizeText(candidate.venueName ?? candidate.city ?? candidate.address ?? "");
  return [titleKey(candidate.title), dayKey(candidate.startsAt), place]
    .filter(Boolean)
    .join("|");
}

/** Token overlap similarity (0..1) — enough for "same event, different wording". */
export function titleSimilarity(a: string, b: string): number {
  const left = new Set(titleKey(a).split(" ").filter((token) => token.length > 2));
  const right = new Set(titleKey(b).split(" ").filter((token) => token.length > 2));
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

const DEDUPE_TIME_TOLERANCE_MS = 3 * 60 * 60 * 1000;
const DEDUPE_DISTANCE_M = 400;

function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Fuzzy cross-source duplicate test, used only when fingerprints differ.
 * Requires a strong title match AND a close time AND the same place —
 * "same venue" alone is never enough.
 */
export function isLikelyDuplicate(
  a: {
    title: string;
    startsAt: string;
    venueName: string | null;
    latitude: number | null;
    longitude: number | null;
  },
  b: typeof a,
): boolean {
  const timeDelta = Math.abs(new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  if (timeDelta > DEDUPE_TIME_TOLERANCE_MS) return false;
  const similarity = titleSimilarity(a.title, b.title);
  const sameVenue =
    Boolean(a.venueName && b.venueName) &&
    normalizeText(a.venueName) === normalizeText(b.venueName);
  const closeCoords =
    a.latitude != null &&
    a.longitude != null &&
    b.latitude != null &&
    b.longitude != null &&
    distanceMeters(
      { lat: a.latitude, lng: a.longitude },
      { lat: b.latitude, lng: b.longitude },
    ) <= DEDUPE_DISTANCE_M;

  if (sameVenue && similarity >= 0.55) return true;
  if (closeCoords && similarity >= 0.7) return true;
  // A ticketing/aggregator listing often carries only the short brand title
  // ("KESH XL") of the organiser's full one. Same venue + same hour + one title
  // fully contained in the other is the same real event, not two markers.
  if ((sameVenue || closeCoords) && titleContains(a.title, b.title)) return true;
  return false;
}

const MIN_CONTAINED_TITLE_CHARS = 6;

/** True when the shorter normalized title is a whole-token substring of the longer. */
export function titleContains(a: string, b: string): boolean {
  const left = titleKey(a);
  const right = titleKey(b);
  const [short, long] = left.length <= right.length ? [left, right] : [right, left];
  if (short.length < MIN_CONTAINED_TITLE_CHARS) return false;
  return long === short || long.startsWith(`${short} `) || long.includes(` ${short} `) || long.endsWith(` ${short}`);
}

/* --------------------------------------------------------- limassol scope -- */

const LIMASSOL_TOKENS = [
  "limassol",
  "lemesos",
  "λεμεσ",
  "лимасол",
  "лимассол",
  "germasogeia",
  "yermasoyia",
  "agios tychon",
  "mouttagiaka",
  "ypsonas",
  "zakaki",
  "kato polemidia",
  "mesa geitonia",
  "agios athanasios",
  "parekklisia",
  "pissouri",
  "pyrgos",
  "erimi",
  "kolossi",
  "episkopi",
  "akrotiri",
  "troodos",
  "omodos",
  "platres",
];

/** Other Cyprus cities — used to reject explicitly non-Limassol rows. */
const OTHER_CITY_TOKENS = [
  "nicosia",
  "lefkosia",
  "λευκωσ",
  "larnaca",
  "larnaka",
  "λαρνακ",
  "paphos",
  "pafos",
  "πάφο",
  "παφο",
  "ayia napa",
  "agia napa",
  "protaras",
  "famagusta",
  "paralimni",
  "polis chrysochous",
];

/**
 * Is this candidate about the Limassol city/district pilot area?
 *
 * Location fields decide, and an explicit other-city location always wins:
 * a Paphos listing that merely *mentions* Limassol in its title is a Paphos
 * event. The title is only a weak hint when the location text says nothing.
 */
export function isLimassolScoped(candidate: ExternalEventCandidate): boolean {
  const place = normalizeText([candidate.city, candidate.venueName, candidate.address].join(" "));
  if (OTHER_CITY_TOKENS.some((token) => place.includes(normalizeText(token)))) return false;
  if (LIMASSOL_TOKENS.some((token) => place.includes(normalizeText(token)))) return true;

  const title = normalizeText(candidate.title);
  if (OTHER_CITY_TOKENS.some((token) => title.includes(normalizeText(token)))) return false;
  if (LIMASSOL_TOKENS.some((token) => title.includes(normalizeText(token)))) return true;

  // Coordinates are the strongest signal when the text is silent.
  if (candidate.latitude != null && candidate.longitude != null)
    return (
      distanceMeters(
        { lat: candidate.latitude, lng: candidate.longitude },
        { lat: 34.7071, lng: 33.0226 },
      ) <= 30_000
    );
  return false;
}
