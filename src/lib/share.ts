/**
 * One implementation of event sharing for the whole app.
 *
 * Every Share button — card, details page, map preview, agenda — calls
 * `shareEvent`. It builds the canonical public URL, composes the invitation
 * text in the active language, tries the Web Share API, falls back to the
 * clipboard, and never fails silently. Closing the native sheet is not an
 * error and produces no toast.
 */
import { toast } from "sonner";

import { intlLocale, type Locale, type TranslateFn } from "@/i18n";

/** Canonical public origin — shared links must work outside the preview host. */
export const PUBLIC_SITE_URL = "https://livesocial.app";

export type ShareableEvent = {
  id: string;
  name: string;
  starts_at: string;
  place?: string | null;
  city?: string | null;
  visibility?: string | null;
};

export type ShareResult = "shared" | "copied" | "cancelled" | "error";

/** Public, stable URL of an event. Works for signed-out visitors. */
export function eventShareUrl(eventId: string) {
  return `${PUBLIC_SITE_URL}/event/${eventId}`;
}

/** Branded share card for link previews and in-app covers. */
export function eventShareCardUrl(eventId: string, absolute = false) {
  const path = `/api/public/event-card/${eventId}.svg`;
  return absolute ? `${PUBLIC_SITE_URL}${path}` : path;
}

/** Static branded Open Graph image (crawler-safe raster). */
export const EVENT_OG_IMAGE = `${PUBLIC_SITE_URL}/og/event-share.jpg`;

export function formatShareWhen(iso: string, locale: Locale) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(intlLocale[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function eventShareLocation(event: ShareableEvent) {
  return [event.place, event.city].filter(Boolean).join(", ");
}

/** The exact text pushed into the native share sheet or the clipboard. */
export function buildEventShareText(event: ShareableEvent, t: TranslateFn, locale: Locale) {
  const lines = [
    t("share.invite", { title: event.name }),
    formatShareWhen(event.starts_at, locale),
    eventShareLocation(event),
  ].filter(Boolean);

  return `${lines.join("\n")}\n\n${t("share.openOn")}\n${eventShareUrl(event.id)}`;
}

function isAbort(error: unknown) {
  return error instanceof DOMException && (error.name === "AbortError" || error.name === "NotAllowedError" && false);
}

/** Legacy clipboard path for browsers without the async clipboard API. */
function legacyCopy(text: string) {
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

/**
 * Shares an event. Resolves with what actually happened so callers can
 * restore their button state without duplicating any messaging.
 */
export async function shareEvent(
  event: ShareableEvent | null | undefined,
  t: TranslateFn,
  locale: Locale,
): Promise<ShareResult> {
  if (!event?.id || !event.name || !event.starts_at) {
    toast.error(t("share.missing"));
    return "error";
  }

  const url = eventShareUrl(event.id);
  const text = buildEventShareText(event, t, locale);
  // Invite-only events are shareable, but the recipient still needs an invite.
  const isPrivate = event.visibility === "invite";

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: event.name, text, url });
      if (isPrivate) toast.message(t("share.privateNote"));
      return "shared";
    } catch (error) {
      // The user dismissing the sheet must never look like a failure.
      if (isAbort(error)) return "cancelled";
    }
  }

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else if (!legacyCopy(url)) {
      throw new Error("clipboard unavailable");
    }
    toast.success(t("share.copied"));
    if (isPrivate) toast.message(t("share.privateNote"));
    return "copied";
  } catch {
    toast.error(t("share.failed"));
    return "error";
  }
}
