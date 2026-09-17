import { useCallback, useMemo, useSyncExternalStore } from "react";

import { en, type Dictionary } from "./en";
import { ru, type Translations } from "./ru";

export type Locale = "en" | "ru";

/**
 * Russian is the default interface language — most product copy is authored in
 * Russian, so falling back to English would mix languages on one screen.
 * English is opt-in through the language switcher.
 */
export const LOCALES: Locale[] = ["en", "ru"];
const STORAGE_KEY = "ls.locale";

const dictionaries: Record<Locale, Translations<Dictionary>> = { en, ru };

export const intlLocale: Record<Locale, string> = { en: "en-GB", ru: "ru-RU" };

/**
 * First run follows the browser locale (`ru*` → Russian, otherwise English).
 * An explicit choice is stored and always wins afterwards.
 */
function detectLocale(): Locale {
  if (typeof window === "undefined") return "ru";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "en" || stored === "ru") return stored;
  const languages = window.navigator?.languages?.length
    ? window.navigator.languages
    : [window.navigator?.language ?? "ru"];
  return languages.some((tag) => tag?.toLowerCase().startsWith("ru")) ? "ru" : "en";
}

/**
 * One process-wide locale store — no per-component listeners, no context
 * re-render cascades. Matches the session store pattern in `useAuth`.
 */
let current: Locale = "ru";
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
  return hydrated ? current : "ru";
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

/**
 * Locale for system catalogs/status maps that live outside React hooks.
 * Matches `useSyncExternalStore`'s server snapshot before hydration so
 * catalog labels and hook strings never disagree in the same render.
 */
export function getRenderLocale(): Locale {
  return hydrated ? current : "en";
}

/** Translate outside a component; resolved lazily on every read. */
export function tSys(key: string, vars?: Vars): string {
  return translate(getRenderLocale(), key, vars);
}

/** Intl locale tag matching the active render locale. */
export function systemIntlLocale(): string {
  return intlLocale[getRenderLocale()];
}

/**
 * Build a `Record<K, string>` whose values resolve on read, so existing
 * `map[key]` call sites stay unchanged while becoming locale-aware.
 */
export function lazyLabels<K extends string>(keys: Record<K, string>): Record<K, string> {
  const target = {} as Record<K, string>;
  for (const id of Object.keys(keys) as K[]) {
    Object.defineProperty(target, id, {
      get: () => tSys(keys[id]),
      enumerable: true,
    });
  }
  return target;
}

/** Attach a lazily translated `label` to a catalog entry. */
export function withLabel<T extends object>(item: T, key: string): T & { label: string } {
  return Object.defineProperty({ ...item }, "label", {
    get: () => tSys(key),
    enumerable: true,
  }) as T & { label: string };
}

/** Subscribe to the active locale and get a stable `t()` for that locale. */
export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getLocale, () => "ru" as Locale);

  const t = useCallback<TranslateFn>((key, vars) => translate(locale, key, vars), [locale]);

  return useMemo(() => ({ locale, t, setLocale, intlLocale: intlLocale[locale] }), [locale, t]);
}

/** Convenience hook when only the translate function is needed. */
export function useT(): TranslateFn {
  return useI18n().t;
}

/**
 * Member counts are the one place where wrong plurals are constantly visible
 * ("1 people", "1 участников"), so they get real plural rules instead of a
 * single template string. Russian uses the standard one/few/many form.
 */
export function memberCountLabel(count: number, locale: Locale = getRenderLocale()): string {
  if (locale === "ru") {
    const mod10 = count % 10;
    const mod100 = count % 100;
    const word =
      mod10 === 1 && mod100 !== 11
        ? "участник"
        : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
          ? "участника"
          : "участников";
    return `${count} ${word}`;
  }
  return `${count} ${count === 1 ? "member" : "members"}`;
}
