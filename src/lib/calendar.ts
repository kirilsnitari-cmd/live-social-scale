/**
 * Calendar export — Google Calendar URL + universal ICS.
 *
 * Deliberately cheap: no OAuth, no Google Calendar API, no background sync.
 * A Google template URL covers Google users, and a downloaded `.ics` covers
 * Apple Calendar, Outlook and everything else. Both are built from the same
 * payload, so what a user sees in the app is what lands in their calendar.
 *
 * Privacy: the payload only ever carries what the viewer is already allowed to
 * see on the surface that offered the button — a public/community event venue,
 * or a meeting place both participants confirmed. Device coordinates and exact
 * live coordinates never reach a calendar entry.
 */

import { PUBLIC_SITE_URL } from "@/lib/share";
import { tSys } from "@/i18n";

export type CalendarPayload = {
  title: string;
  start: string | Date;
  /** Falls back to start + 2h, matching the app's event duration fallback. */
  end?: string | Date | null;
  /** Venue name / address — human readable, never raw device coordinates. */
  location?: string | null;
  description?: string | null;
  /** Canonical Live Social link included in the calendar description. */
  url?: string | null;
  /** Community attribution, e.g. "Hustlers" → "Организатор: Hustlers". */
  communityName?: string | null;
};

const FALLBACK_DURATION_MS = 2 * 60 * 60 * 1000;

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** `20260827T182100Z` — the only datetime format both Google and ICS accept. */
function stamp(date: Date) {
  return `${date.toISOString().replace(/[-:]/g, "").split(".")[0]}Z`;
}

function resolveRange(payload: CalendarPayload) {
  const start = toDate(payload.start);
  if (!start) return null;
  const end = toDate(payload.end) ?? new Date(start.getTime() + FALLBACK_DURATION_MS);
  return {
    start,
    end: end.getTime() > start.getTime() ? end : new Date(start.getTime() + FALLBACK_DURATION_MS),
  };
}

/** Description body shared by Google and ICS so both read identically. */
export function calendarDescription(payload: CalendarPayload) {
  return [
    payload.description?.trim() || null,
    payload.communityName ? tSys("sys.organizerNamed", { name: payload.communityName }) : null,
    payload.url || null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Google Calendar "add event" template URL — opens a prefilled draft. */
export function googleCalendarUrl(payload: CalendarPayload): string | null {
  const range = resolveRange(payload);
  if (!range) return null;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: payload.title,
    dates: `${stamp(range.start)}/${stamp(range.end)}`,
  });
  const details = calendarDescription(payload);
  if (details) params.set("details", details);
  if (payload.location) params.set("location", payload.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** RFC 5545 escaping: commas, semicolons, backslashes and newlines. */
function escapeIcs(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/** Long lines must be folded at 75 octets or strict parsers reject the file. */
function foldIcs(line: string) {
  if (line.length <= 73) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 73));
  rest = rest.slice(73);
  while (rest.length) {
    parts.push(` ${rest.slice(0, 72)}`);
    rest = rest.slice(72);
  }
  return parts.join("\r\n");
}

/** A complete, importable single-event VCALENDAR document. */
export function buildIcs(payload: CalendarPayload, uid: string): string | null {
  const range = resolveRange(payload);
  if (!range) return null;
  const details = calendarDescription(payload);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Live Social//Calendar//RU",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(range.start)}`,
    `DTEND:${stamp(range.end)}`,
    `SUMMARY:${escapeIcs(payload.title)}`,
    payload.location ? `LOCATION:${escapeIcs(payload.location)}` : null,
    details ? `DESCRIPTION:${escapeIcs(details)}` : null,
    payload.url ? `URL:${payload.url}` : null,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcs(tSys("sys.startingSoon"))}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean) as string[];

  return lines.map(foldIcs).join("\r\n");
}

function slugifyFilename(title: string) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-zа-я0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "live-social"
  );
}

/** Triggers a browser download of the `.ics` file. Returns false when blocked. */
export function downloadIcs(payload: CalendarPayload, uid: string): boolean {
  if (typeof document === "undefined") return false;
  const ics = buildIcs(payload, uid);
  if (!ics) return false;
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slugifyFilename(payload.title)}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
  return true;
}

/** Canonical event link for calendar payloads. */
export function eventCalendarUrl(eventId: string) {
  return `${PUBLIC_SITE_URL}/event/${eventId}`;
}

/** Deep link to a confirmed personal meeting card (participants only). */
export function meetingCalendarUrl(connectionId: string) {
  return `${PUBLIC_SITE_URL}/meeting/${connectionId}`;
}

/**
 * Remembering that a user already exported something keeps "Add to calendar"
 * from behaving like an unfinished required step forever.
 */
const ADDED_KEY = "ls.calendar.added";

function readAdded(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ADDED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function isInCalendar(uid: string) {
  return readAdded().includes(uid);
}

export function markInCalendar(uid: string) {
  if (typeof window === "undefined") return;
  const next = [...new Set([...readAdded(), uid])].slice(-200);
  try {
    window.localStorage.setItem(ADDED_KEY, JSON.stringify(next));
  } catch {
    // Private mode / quota — the button simply keeps its neutral label.
  }
}
