/**
 * Lightweight first-visit flag for the Welcome cover.
 *
 * Only the root map experience is gated: intentful deep links (event, community,
 * invite, referral, meeting, notification, auth return) must never be blocked.
 */
const KEY = "ls.first-visit.seen";

export function hasSeenWelcome(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
}

export function markWelcomeSeen(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    // Private-mode storage failures must never break navigation.
  }
}
