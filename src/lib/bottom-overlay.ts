/**
 * Bottom-overlay priority — the smallest possible coordination layer.
 *
 * Two independent surfaces live in the same physical slot above the tab bar:
 * the actionable social activity peek and the install promotion. An incoming
 * Hi or meeting proposal must never be covered by "add to Home Screen", so the
 * peek publishes one boolean here and the install banner reads it. This is
 * deliberately NOT a generic overlay framework: one flag, no z-index registry.
 */
import { useSyncExternalStore } from "react";

let active = false;
const listeners = new Set<() => void>();

export function setSocialActivityActive(next: boolean) {
  if (active === next) return;
  active = next;
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

/** True while an actionable social activity card occupies the bottom slot. */
export function useSocialActivityActive() {
  return useSyncExternalStore(
    subscribe,
    () => active,
    () => false,
  );
}
