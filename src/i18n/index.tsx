import { useCallback, useMemo, useSyncExternalStore } from "react";

import { en, type Dictionary } from "./en";
import { ru, type Translations } from "./ru";

export type Locale = "en" | "ru";

/** English is the default; Russian is opt-in through detection or user choice. */
export const LOCALES: Locale[] = ["en", "ru"];
const STORAGE_KEY = "ls.locale";

const dictionaries: Record<Locale, Translations<Dictionary>> = { en, ru };

export const intlLocale: Record<Locale, string> = { en: "en-GB", ru: "ru-RU" };

function detectLocale(): Locale {
  if (typeof window === "undefined") return "en";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "en" || stored === "ru") return stored;
  const candidates = [
    ...(navigator.languages ?? []),
    navigator.language,
    (navigator as { userLanguage?: string }).userLanguage ?? "",
  ];
  // Only Russian is detected explicitly — everything else falls back to English.
  return candidates.some((tag) => tag?.toLowerCase().startsWith("ru")) ? "ru" : "en";
}

/**
 * One process-wide locale store — no per-component listeners, no context
 * re-render cascades. Matches the session store pattern in `useAuth`.
 */
let current: Locale = "en";
let hydrated = false;
const subscribers = new Set<() => void>();

function applyDocumentLanguage(locale: Locale) {
  if (typeof document !== "undefined") document.documentElement.lang = locale;
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  if (!hydrated) {
    hydrated = true;
    current = detectLocale();
    applyDocumentLanguage(current);
  }
  return () => subscribers.delete(notify);
}

export function setLocale(locale: Locale) {
  if (locale === current) return;
  current = locale;
  hydrated = true;
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, locale);
  applyDocumentLanguage(locale);
  subscribers.forEach((notify) => notify());
}

export function getLocale(): Locale {
  return hydrated ? current : "en";
}

type Vars = Record<string, string | number>;

function resolve(dictionary: unknown, path: string): string | undefined {
  const value = path
    .split(".")
    .reduce<unknown>(
      (node, key) =>
        node && typeof node === "object" ? (node as Record<string, unknown>)[key] : undefined,
      dictionary,
    );
  return typeof value === "string" ? value : undefined;
}

function interpolate(template: string, vars?: Vars) {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

export function translate(locale: Locale, key: string, vars?: Vars): string {
  const value = resolve(dictionaries[locale], key) ?? resolve(en, key);
  if (value === undefined) {
    if (import.meta.env.DEV) console.warn(`[i18n] missing key: ${key}`);
    return key;
  }
  return interpolate(value, vars);
}

export type TranslateFn = (key: string, vars?: Vars) => string;

/** Subscribe to the active locale and get a stable `t()` for that locale. */
export function useI18n() {
  const locale = useSyncExternalStore(
    subscribe,
    getLocale,
    () => "en" as Locale,
  );

  const t = useCallback<TranslateFn>((key, vars) => translate(locale, key, vars), [locale]);

  return useMemo(
    () => ({ locale, t, setLocale, intlLocale: intlLocale[locale] }),
    [locale, t],
  );
}

/** Convenience hook when only the translate function is needed. */
export function useT(): TranslateFn {
  return useI18n().t;
}
