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

/* ------------------------------------------------------------------ *
 * Real Web Push subscriptions (additional delivery channel only).
 *
 * In-app `notifications` stay the source of truth: enabling or disabling a
 * device changes nothing except whether the phone also rings.
 * ------------------------------------------------------------------ */

export type PhonePushStatus =
  | "unsupported" // browser has no Web Push at all
  | "needs-install" // iOS/iPadOS Safari: only works from the Home Screen app
  | "blocked" // permission denied in browser settings
  | "enabled"
  | "disabled";

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function isIosLike() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iPadOsDesktop = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPad|iPhone|iPod/.test(ua) || iPadOsDesktop;
}

export function pushCapability(): "ok" | "unsupported" | "needs-install" {
  if (typeof window === "undefined") return "unsupported";
  const hasApi =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!hasApi) return isIosLike() && !isStandalone() ? "needs-install" : "unsupported";
  if (isIosLike() && !isStandalone()) return "needs-install";
  return "ok";
}

/** base64url VAPID key → the Uint8Array the PushManager expects. */
function decodeVapidKey(key: string): Uint8Array<ArrayBuffer> {
  const padded = key.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function encodeKey(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (pushCapability() !== "ok") return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

/** Creates (or reuses) the device subscription. Must be called from a tap. */
export async function createPushSubscription(vapidPublicKey: string) {
  markPushAsked();
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    return { status: permission === "denied" ? "blocked" : "disabled" } as const;

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeVapidKey(vapidPublicKey),
    }));

  return {
    status: "enabled" as const,
    payload: {
      endpoint: subscription.endpoint,
      p256dh: encodeKey(subscription.getKey("p256dh")),
      auth: encodeKey(subscription.getKey("auth")),
    },
  };
}

/** Removes the browser subscription and returns its endpoint for server cleanup. */
export async function removePushSubscription(): Promise<string | null> {
  const subscription = await currentPushSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  try {
    await subscription.unsubscribe();
  } catch {
    // Server-side removal below is what stops delivery.
  }
  return endpoint;
}

/**
 * Serializes the browser's CURRENT subscription so the server can re-associate
 * it with the signed-in account. This runs on every mount of the device row,
 * which is what makes correctness independent of logout cleanup succeeding.
 */
export async function pushSubscriptionPayload() {
  const subscription = await currentPushSubscription();
  if (!subscription) return null;
  const p256dh = encodeKey(subscription.getKey("p256dh"));
  const auth = encodeKey(subscription.getKey("auth"));
  if (!p256dh || !auth) return null;
  return { endpoint: subscription.endpoint, p256dh, auth };
}
