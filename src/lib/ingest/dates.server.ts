/**
 * Visible-date parsing for sources that publish dates only as human text.
 *
 * Shared by the public-page parsers (City of Dreams, and any future venue that
 * prints "19 September 2026 · 20:30"). Supports English and Greek month names,
 * single dates, day ranges and time ranges. It never guesses: anything it
 * cannot read with certainty returns null so the pipeline rejects the row
 * instead of inventing a date.
 */
import { CYPRUS_TZ } from "./types";
import { zonedWallClockToUtc } from "./normalize.server";

const EN_MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/** Greek month stems cover both nominative and genitive forms. */
const EL_MONTH_STEMS = [
  ["ιανουαρ"],
  ["φεβρουαρ"],
  ["μαρτ"],
  ["απριλ"],
  ["μα", "μαΐ", "μαι"],
  ["ιουν"],
  ["ιουλ"],
  ["αυγουστ"],
  ["σεπτεμβρ", "σεπτ"],
  ["οκτωβρ", "οκτ"],
  ["νοεμβρ", "νοε"],
  ["δεκεμβρ", "δεκ"],
];

/** "Sep", "September", "Σεπτεμβρίου" → 1-12, or null. */
export function monthFromName(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const name = raw
    .trim()
    .toLowerCase()
    .replace(/[.,]/g, "")
    .normalize("NFC");
  const en = EN_MONTHS.findIndex((month) => month.startsWith(name.slice(0, 3)) && name.length >= 3);
  if (en !== -1 && /^[a-z]+$/.test(name)) return en + 1;
  for (let index = 0; index < EL_MONTH_STEMS.length; index += 1) {
    if (EL_MONTH_STEMS[index].some((stem) => name.startsWith(stem))) return index + 1;
  }
  return null;
}

export type DateParts = { year: number; month: number; day: number };
export type VisibleDate = { start: DateParts; end: DateParts | null };

const MONTH_WORD = "[A-Za-zΆ-Ωά-ώΐΰ]{3,12}";
const DASH = "[–—\\-/]|to|until|έως|ως";

function parts(day: number, month: number, year: number): DateParts | null {
  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 2000 || year > 2100) return null;
  return { year, month, day };
}

/**
 * Reads the first date (or day range) out of a human string.
 * Handles: "19 September 2026", "9 – 11 October 2026",
 * "25 Sep 2026 - 27 Sep 2026", "19/09/2026", "Σάββατο 20 Σεπτεμβρίου 2026".
 */
export function parseVisibleDate(raw: string | null | undefined, fallbackYear?: number): VisibleDate | null {
  if (!raw) return null;
  const text = raw.replace(/\s+/g, " ").trim();
  const year = fallbackYear ?? new Date().getUTCFullYear();

  // 25 Sep 2026 - 27 Sep 2026  |  9 - 11 October 2026
  const range = new RegExp(
    `(\\d{1,2})\\s*(${MONTH_WORD})?\\s*(\\d{4})?\\s*(?:${DASH})\\s*(\\d{1,2})\\s+(${MONTH_WORD})\\s*(\\d{4})?`,
    "i",
  ).exec(text);
  if (range) {
    const endMonth = monthFromName(range[5]);
    const startMonth = monthFromName(range[2]) ?? endMonth;
    const endYear = Number(range[6] ?? range[3] ?? year);
    const startYear = Number(range[3] ?? range[6] ?? year);
    if (startMonth && endMonth) {
      const start = parts(Number(range[1]), startMonth, startYear);
      const end = parts(Number(range[4]), endMonth, endYear);
      if (start && end) return { start, end };
    }
  }

  // 19 September 2026 (day first) — the common Cyprus/Greek form
  const dayFirst = new RegExp(`(\\d{1,2})\\s+(${MONTH_WORD})\\.?\\s*(\\d{4})?`, "i").exec(text);
  if (dayFirst) {
    const month = monthFromName(dayFirst[2]);
    const start = month ? parts(Number(dayFirst[1]), month, Number(dayFirst[3] ?? year)) : null;
    if (start) return { start, end: null };
  }

  // September 19, 2026 (month first)
  const monthFirst = new RegExp(`(${MONTH_WORD})\\.?\\s+(\\d{1,2})(?:,)?\\s*(\\d{4})?`, "i").exec(text);
  if (monthFirst) {
    const month = monthFromName(monthFirst[1]);
    const start = month ? parts(Number(monthFirst[2]), month, Number(monthFirst[3] ?? year)) : null;
    if (start) return { start, end: null };
  }

  // 19/09/2026 or 19.09.2026 or 2026-09-19
  const numeric = /(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[/.](\d{1,2})[/.](\d{4})/.exec(text);
  if (numeric) {
    const start = numeric[1]
      ? parts(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]))
      : parts(Number(numeric[4]), Number(numeric[5]), Number(numeric[6]));
    if (start) return { start, end: null };
  }

  return null;
}

export type TimeRange = { startMinutes: number; endMinutes: number | null };

/** "12:00 - 18:30", "20:30", "8:30 PM", "Doors 19:00" → minutes since midnight. */
export function parseTimeRange(raw: string | null | undefined): TimeRange | null {
  if (!raw) return null;
  const matches = [
    ...raw.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|π\.?μ\.?|μ\.?μ\.?)?/gi),
  ].flatMap((match) => {
    let hour = Number(match[1]);
    const minute = Number(match[2] ?? "0");
    const suffix = match[3]?.toLowerCase();
    const isPm = suffix === "pm" || suffix?.startsWith("μ.μ") || suffix === "μμ";
    const isAm = suffix === "am" || suffix?.startsWith("π.μ") || suffix === "πμ";
    // A bare number with no minutes and no am/pm is not a time ("Hall 3").
    if (!match[2] && !suffix) return [];
    if (isPm && hour < 12) hour += 12;
    if (isAm && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return [];
    return [hour * 60 + minute];
  });
  if (!matches.length) return null;
  return { startMinutes: matches[0], endMinutes: matches[1] ?? null };
}

/** Local Cyprus wall clock → UTC ISO instant. */
export function toUtcIso(date: DateParts, minutes: number | null, defaultHour = 9): string {
  return zonedWallClockToUtc(
    {
      year: date.year,
      month: date.month,
      day: date.day,
      hour: minutes == null ? defaultHour : Math.floor(minutes / 60),
      minute: minutes == null ? 0 : minutes % 60,
    },
    CYPRUS_TZ,
  ).toISOString();
}
