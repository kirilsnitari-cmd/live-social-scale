/**
 * Location contract — the only place in the app allowed to call
 * `navigator.geolocation`.
 *
 * Rules encoded here (MVP release pass 1):
 * 1. Nothing requests a position on app load, auth, map init or navigation.
 * 2. Every request originates from an explicit user action (Go Live, recenter,
 *    "use my location", city detection).
 * 3. Before the first native browser prompt the user sees a short contextual
 *    explanation. Only "Allow location" reaches the browser API.
 * 4. A denial is remembered, so the app never nags the same user again.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useI18n } from "@/i18n";

export type LocationConsent = "unknown" | "granted" | "denied";

const STORAGE_KEY = "ls.geo-consent";

let consent: LocationConsent = "unknown";
let hydrated = false;
const subscribers = new Set<() => void>();

/** Pending explanation prompt — at most one at a time. */
type PendingPrompt = { reason: string; resolve: (allowed: boolean) => void };
let pending: PendingPrompt | null = null;

function emit() {
  subscribers.forEach((notify) => notify());
}

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "granted" || raw === "denied") consent = raw;
  } catch {
    // Private mode: consent simply stays session-scoped.
  }
}

function persist(next: LocationConsent) {
  consent = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage failures — the in-memory value still works.
  }
  emit();
}

function subscribe(notify: () => void) {
  hydrate();
  subscribers.add(notify);
  return () => subscribers.delete(notify);
}

/** Consent state without triggering anything. */
export function getLocationConsent(): LocationConsent {
  hydrate();
  return consent;
}

/** True when a position may be read silently (the user already agreed). */
export function hasLocationConsent(): boolean {
  return getLocationConsent() === "granted";
}

/**
 * Clears a remembered denial so an explicit "try again" can reach the browser
 * once more (used by the blocked-permission recovery state in Go Live).
 */
export function clearLocationDenial() {
  hydrate();
  if (consent !== "denied") return;
  consent = "unknown";
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // In-memory reset is enough.
  }
  emit();
}

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10_000,
  maximumAge: 300_000,
};

function readPosition(options?: PositionOptions) {
  return new Promise<GeolocationPosition | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      () => {
        persist("denied");
        resolve(null);
      },
      { ...GEO_OPTIONS, ...options },
    );
  });
}

/**
 * Ask for the device position after an explicit user action.
 *
 * @param reason short human explanation shown in the pre-permission sheet.
 * @param options `{ silent: true }` never shows the sheet and only resolves a
 *   position when consent was already granted (used for nice-to-have distances).
 */
export async function requestPosition(
  reason: string,
  options?: { silent?: boolean; geo?: PositionOptions },
): Promise<GeolocationPosition | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  hydrate();

  if (consent === "granted") return readPosition(options?.geo);
  if (options?.silent) return null;
  // A previous denial is respected: no repeated prompting.
  if (consent === "denied") return null;

  const allowed = await new Promise<boolean>((resolve) => {
    pending = { reason, resolve };
    emit();
  });
  if (!allowed) {
    persist("denied");
    return null;
  }
  persist("granted");
  return readPosition(options?.geo);
}

/** Reactive consent value for UI copy ("location off" hints etc.). */
export function useLocationConsent() {
  const value = useSyncExternalStore(
    subscribe,
    () => getLocationConsent(),
    () => "unknown" as LocationConsent,
  );
  return value;
}

function usePendingPrompt() {
  const [prompt, setPrompt] = useState<PendingPrompt | null>(null);
  useEffect(() => {
    const notify = () => setPrompt(pending);
    subscribers.add(notify);
    notify();
    return () => {
      subscribers.delete(notify);
    };
  }, []);
  return prompt;
}

/**
 * Mounted once in the root: the lightweight contextual explanation shown before
 * the first native browser permission dialog.
 */
export function LocationConsentDialog() {
  const prompt = usePendingPrompt();

  const answer = useCallback((allowed: boolean) => {
    const current = pending;
    pending = null;
    emit();
    current?.resolve(allowed);
  }, []);

  return (
    <Drawer open={Boolean(prompt)} onOpenChange={(open) => !open && answer(false)}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="space-y-4 pt-3">
          <DrawerTitle className="text-lg">Показать, что вы рядом?</DrawerTitle>
          <p className="text-sm text-muted-foreground">
            {prompt?.reason ??
              "Live Social использует местоположение, чтобы связать вас с активностью рядом."}{" "}
            Точное местоположение никогда не показывается публично — на карте видна только
            приблизительная зона.
          </p>
          <div className="grid gap-2">
            <Button variant="live" size="lg" onClick={() => answer(true)}>
              Разрешить местоположение
            </Button>
            <Button variant="glass" size="lg" onClick={() => answer(false)}>
              Не сейчас
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
