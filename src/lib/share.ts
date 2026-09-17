/**
 * One implementation of sharing for the whole app — events and communities.
 *
 * Every Share button calls `shareEvent` or `shareCommunity`. Each builds its own
 * canonical public URL and its own invitation text in the active language, tries
 * the Web Share API, falls back to the clipboard, and never fails silently.
 * Community sharing has its own copy, so a community can never report an event
 * error. Closing the native sheet is not an error and produces no toast.
 */

import { toast } from "sonner";

import { intlLocale, memberCountLabel, type Locale, type TranslateFn } from "@/i18n";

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

/**
 * ONE canonical share card for every public LiveSocial link.
 *
 * Branding pass: root, /join, live, community and event links all preview with
 * the same approved universal cover. Per-entity dynamic cards may return later,
 * but for now every helper below resolves to this single versioned asset, so no
 * retired artwork can ever be referenced in active metadata.
 */
export const UNIVERSAL_OG_IMAGE = `${PUBLIC_SITE_URL}/og/livesocial-sharing-20260917.jpg`;

export const UNIVERSAL_OG_IMAGE_TYPE = "image/jpeg";
export const UNIVERSAL_OG_IMAGE_ALT =
  "LiveSocial — Live life. Together. People, events and communities nearby.";

/** Full, absolute-URL image metadata block shared by every public route. */
export function universalOgImageMeta() {
  return [
    { property: "og:image", content: UNIVERSAL_OG_IMAGE },
    { property: "og:image:secure_url", content: UNIVERSAL_OG_IMAGE },
    { property: "og:image:type", content: UNIVERSAL_OG_IMAGE_TYPE },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:image:alt", content: UNIVERSAL_OG_IMAGE_ALT },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: UNIVERSAL_OG_IMAGE },
    { name: "twitter:image:alt", content: UNIVERSAL_OG_IMAGE_ALT },
  ];
}

/** Kept for call sites; all card helpers now resolve to the universal cover. */
export function eventShareCardUrl(_eventId: string, _absolute = false) {
  return UNIVERSAL_OG_IMAGE;
}

export function communityShareCardUrl(_key: string, _absolute = false) {
  return UNIVERSAL_OG_IMAGE;
}

export function liveShareCardUrl(_liveId: string, _absolute = false) {
  return UNIVERSAL_OG_IMAGE;
}

export const SITE_OG_IMAGE = UNIVERSAL_OG_IMAGE;

/** Root cards are no longer locale-specific: one universal card for everyone. */
export function homeOgImage(_locale?: Locale) {
  return UNIVERSAL_OG_IMAGE;
}

export const EVENT_OG_IMAGE = UNIVERSAL_OG_IMAGE;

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
  void t;
  const meta = [formatShareWhen(event.starts_at, locale), eventShareLocation(event)]
    .filter(Boolean)
    .join(" · ");

  // Name and one compact meta line. The URL is passed separately to the share
  // sheet (and copied on its own), so it must never appear inside the text.
  return [event.name, meta].filter(Boolean).join("\n");
}

function isAbort(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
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

/* ------------------------------------------------------------------ *
 * Communities — a separate implementation with its own copy and URLs. *
 * ------------------------------------------------------------------ */

export type ShareableCommunity = {
  id: string;
  /** Pretty public slug — preferred for the canonical /c/<slug> URL. */
  slug?: string | null;
  name: string;
  category?: string | null;
  city?: string | null;
  visibility?: string | null;
  /** Public member count, in either shape the surfaces already use. */
  memberCount?: number | null;
  member_count?: number | null;
};

/**
 * Public, stable URL of a community. Works for signed-out visitors.
 * Prefers the pretty `/c/<slug>` form; the legacy `/community/<id>` URL stays
 * as a fallback for the rare row without a slug (it redirects to the slug).
 */
export function communityShareUrl(community: Pick<ShareableCommunity, "id" | "slug">) {
  return community.slug
    ? `${PUBLIC_SITE_URL}/c/${encodeURIComponent(community.slug)}`
    : `${PUBLIC_SITE_URL}/community/${community.id}`;
}

/**
 * Secure invitation URL — a credential, not a share link.
 *
 * The token is 256 random bits minted server-side; the community slug and id
 * are never used as the secret. Opening `/c/<slug>` never grants membership.
 */
export function communityInviteUrl(token: string) {
  return `${PUBLIC_SITE_URL}/invite/community/${encodeURIComponent(token)}`;
}

/** The exact text pushed into the native share sheet or the clipboard. */
export function buildCommunityShareText(community: ShareableCommunity, t: TranslateFn) {
  const members = community.memberCount ?? community.member_count;
  const meta = [
    community.category,
    community.city,
    typeof members === "number" ? memberCountLabel(members) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  // One invitation line and one compact meta line — never the URL itself.
  return [t("shareCommunity.joinLine", { title: community.name }), meta].filter(Boolean).join("\n");
}

/** Shares a community. Never emits event-related messaging. */
export async function shareCommunity(
  community: ShareableCommunity | null | undefined,
  t: TranslateFn,
): Promise<ShareResult> {
  if (!community?.id || !community.name) {
    toast.error(t("shareCommunity.missing"));
    return "error";
  }

  const url = communityShareUrl(community);
  const text = buildCommunityShareText(community, t);
  const isPrivate = community.visibility === "private";

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: community.name, text, url });
      if (isPrivate) toast.message(t("shareCommunity.privateNote"));
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "cancelled";
    }
  }

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else if (!legacyCopy(url)) {
      throw new Error("clipboard unavailable");
    }
    toast.success(t("shareCommunity.copied"));
    if (isPrivate) toast.message(t("shareCommunity.privateNote"));
    return "copied";
  } catch {
    toast.error(t("shareCommunity.failed"));
    return "error";
  }
}

/* ------------------------------------------------------------------ *
 * Live statuses — immediate, privacy-first: activity + one URL only.  *
 * ------------------------------------------------------------------ */

export type ShareableLive = { id: string; activity?: string | null };

/** Public deep link to a live status on the map. */
export function liveShareUrl(liveId: string) {
  return `${PUBLIC_SITE_URL}/?live=${encodeURIComponent(liveId)}`;
}

/**
 * Shares a live status. Only the activity label ever leaves the app — never
 * coordinates or profile fields.
 */
export async function shareLive(live: ShareableLive, t: TranslateFn): Promise<ShareResult> {
  const url = liveShareUrl(live.id);
  const title = live.activity?.trim() || t("shareLive.title");
  // Activity copy only — the URL is carried by the share sheet's `url` field.
  const text = t("shareLive.now");

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "cancelled";
    }
  }

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else if (!legacyCopy(url)) {
      throw new Error("clipboard unavailable");
    }
    toast.success(t("shareLive.copied"));
    return "copied";
  } catch {
    toast.error(t("shareLive.failed"));
    return "error";
  }
}

/* ------------------------------------------------------------------ *
 * The app itself — personal invite links (referral attribution only). *
 * ------------------------------------------------------------------ */

/**
 * Personal invite link to LiveSocial. `code` is the profile's stable referral code.
 *
 * Generic sharing points at `/join` — a fresh crawler identity with its own
 * server-rendered card, so old cached previews of `/` never resurface.
 */
export function appShareUrl(code?: string | null) {
  return code
    ? `${PUBLIC_SITE_URL}/join?ref=${encodeURIComponent(code)}`
    : `${PUBLIC_SITE_URL}/join`;
}

/**
 * Shares LiveSocial itself.
 *
 * Native sheet carries only a title and the bare app URL — no `text` field — so
 * social platforms render the rich Open Graph preview instead of a marketing
 * paragraph, and WhatsApp can't duplicate the URL. Clipboard fallback copies
 * the bare URL only. Dismissing the sheet is a no-op, never an error.
 */
export async function shareApp(
  code: string | null | undefined,
  t: TranslateFn,
): Promise<ShareResult> {
  // A signed-in surface must never silently downgrade to the generic URL.
  if (!code) {
    toast.error(t("shareApp.codeFailed"));
    return "error";
  }
  const url = appShareUrl(code);
  const title = t("shareApp.title");

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "cancelled";
    }
  }

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else if (!legacyCopy(url)) {
      throw new Error("clipboard unavailable");
    }
    toast.success(t("shareApp.copied"));
    return "copied";
  } catch {
    toast.error(t("shareApp.failed"));
    return "error";
  }
}
