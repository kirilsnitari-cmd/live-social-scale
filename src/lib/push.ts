/**
 * Push permission — contextual only.
 *
 * The browser prompt is never opened on load, on signup, on the map or on a
 * community page. It is opened from exactly one place: an explicit "Enable
 * reminders" tap after a meaningful action (the first RSVP). In-app
 * notifications are the source of truth, so declining changes nothing about
 * whether the user sees their reminders — only whether the OS also shows them.
 */

const ASKED_KEY = "ls.push.asked";

export type PushState = "unsupported" | "granted" | "denied" | "default";

export function pushState(): PushState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission as PushState;
}

/** True once the user has seen the in-app prompt, whatever they answered. */
export function wasPushAsked() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return true;
  }
}

export function markPushAsked() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // Private mode: we simply may ask again next session.
  }
}

/** Should the contextual card be offered at all right now? */
export function shouldOfferPush() {
  return pushState() === "default" && !wasPushAsked();
}

/**
 * Opens the real browser prompt. Only ever called from an explicit
 * "Enable reminders" button — never automatically.
 */
export async function requestPushPermission(): Promise<PushState> {
  markPushAsked();
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  try {
    const result = await Notification.requestPermission();
    return result as PushState;
  } catch {
    return "denied";
  }
}
