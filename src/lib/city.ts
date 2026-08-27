/**
 * Active city — the single source of truth for where the app is looking.
 *
 * There is no hardcoded launch city: the city comes from the device position on
 * first launch, from a manual pick, or stays unknown until the user chooses.
 * The value is persisted so returning users land on their city instantly.
 */
import { useCallback, useSyncExternalStore } from "react";

import { reverseGeocodeCity, type CitySuggestion } from "@/lib/geocode";
import { requestPosition } from "@/lib/location-consent";

export type ActiveCity = {
  name: string;
  lat: number;
  lng: number;
  countryCode: string | null;
  /** How we learned about this city — a manual pick is never overwritten. */
  source: "device" | "manual";
};

export type CityStatus = "unknown" | "detecting" | "ready" | "denied" | "unavailable";

const STORAGE_KEY = "ls.city";

/** Neutral world view used only while no city is known. */
export const WORLD_VIEW = { lat: 25, lng: 10, zoom: 1.4 } as const;
export const CITY_ZOOM = 12.4;

type CitySnapshot = { city: ActiveCity | null; status: CityStatus };

let snapshot: CitySnapshot = { city: null, status: "unknown" };
const serverSnapshot: CitySnapshot = { city: null, status: "unknown" };
const subscribers = new Set<() => void>();
let hydrated = false;

function emit(next: CitySnapshot) {
  snapshot = next;
  subscribers.forEach((notify) => notify());
}

function read(): ActiveCity | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveCity;
    if (typeof parsed?.lat !== "number" || typeof parsed?.lng !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function persist(city: ActiveCity) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(city));
  } catch {
    // Private-mode storage failures must not break the map.
  }
}

export function setActiveCity(city: ActiveCity) {
  persist(city);
  emit({ city, status: "ready" });
}

export function cityFromSuggestion(
  suggestion: CitySuggestion,
  source: ActiveCity["source"],
): ActiveCity {
  return {
    name: suggestion.name,
    lat: suggestion.lat,
    lng: suggestion.lng,
    countryCode: suggestion.countryCode,
    source,
  };
}

/**
 * Ask the device for a position, then resolve it to a city name.
 * Only ever called from an explicit user action ("use my location"), and the
 * request itself goes through the consent gate.
 */
export async function detectCity(): Promise<ActiveCity | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    emit({ ...snapshot, status: "unavailable" });
    return null;
  }
  emit({ ...snapshot, status: "detecting" });

  const position = await requestPosition(
    "Live Social определит ваш город, чтобы показать активность рядом.",
    { geo: { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 } },
  );

  if (!position) {
    emit({ ...snapshot, status: snapshot.city ? "ready" : "denied" });
    return null;
  }

  const { latitude, longitude } = position.coords;
  let resolved: CitySuggestion | null = null;
  try {
    resolved = await reverseGeocodeCity(latitude, longitude);
  } catch {
    resolved = null;
  }

  const city: ActiveCity = resolved
    ? cityFromSuggestion(resolved, "device")
    : { name: "", lat: latitude, lng: longitude, countryCode: null, source: "device" };
  setActiveCity(city);
  return city;
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  if (!hydrated) {
    hydrated = true;
    const stored = read();
    if (stored) snapshot = { city: stored, status: "ready" };
  }
  return () => subscribers.delete(notify);
}

/**
 * Active city plus the actions that change it. One shared store, so extra
 * consumers never add listeners or duplicate geolocation requests.
 */
export function useCity() {
  const { city, status } = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => serverSnapshot,
  );

  const select = useCallback((suggestion: CitySuggestion) => {
    setActiveCity(cityFromSuggestion(suggestion, "manual"));
  }, []);

  const detect = useCallback(() => detectCity(), []);

  return {
    city,
    status,
    /** Coordinates to look at — the city, or a neutral world view. */
    center: city ? { lat: city.lat, lng: city.lng } : { lat: WORLD_VIEW.lat, lng: WORLD_VIEW.lng },
    zoom: city ? CITY_ZOOM : WORLD_VIEW.zoom,
    select,
    detect,
  };
}
