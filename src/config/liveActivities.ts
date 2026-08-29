import type { LucideIcon } from "lucide-react";
import {
  Beer,
  BookOpen,
  Briefcase,
  Coffee,
  Dumbbell,
  Footprints,
  Gamepad2,
  Flower2,
  Sparkles,
  Trophy,
  Waves,
} from "lucide-react";

import { LOCALES, translate, tSys } from "@/i18n";

export type LiveActivity = {
  id: string;
  label: string;
  icon: LucideIcon;
  accent: "live" | "social";
};

function live(id: string, icon: LucideIcon, accent: "live" | "social"): LiveActivity {
  return Object.defineProperty({ id, icon, accent } as LiveActivity, "label", {
    get: () => tSys(`catalog.live.${id}`),
    enumerable: true,
  });
}

/** Activity catalog for the "Go Live" sheet — add an entry and it appears. */
export const liveActivities: LiveActivity[] = [
  live("coffee", Coffee, "social"),
  live("run", Footprints, "live"),
  live("tennis", Trophy, "live"),
  live("drinks", Beer, "live"),
  live("walk", Footprints, "social"),
  live("coworking", Briefcase, "social"),
  live("yoga", Flower2, "social"),
  live("beach", Waves, "social"),
  live("books", BookOpen, "social"),
  live("gaming", Gamepad2, "live"),
  live("other", Sparkles, "live"),
];

/** Kept for compatibility with existing icon imports. */
export const fallbackActivityIcon: LucideIcon = Dumbbell;

/** Hard cap for any live check-in, including "until I stop". */
export const LIVE_MAX_MINUTES = 12 * 60;

const LIVE_DURATION_MINUTES: Record<string, number> = {
  "15": 15,
  "30": 30,
  "60": 60,
  "120": 120,
  until: LIVE_MAX_MINUTES,
};

export const liveDurations = Object.keys(LIVE_DURATION_MINUTES).map((id) =>
  Object.defineProperty({ id, minutes: LIVE_DURATION_MINUTES[id] }, "label", {
    get: () => tSys(`catalog.liveDuration.${id}`),
    enumerable: true,
  }),
) as { id: string; label: string; minutes: number }[];

export const liveRadii = (["500", "1500", "3000"] as const).map((id) =>
  Object.defineProperties(
    { id, meters: Number(id) },
    {
      label: { get: () => tSys(`catalog.liveRadius.${id}.label`), enumerable: true },
      hint: { get: () => tSys(`catalog.liveRadius.${id}.hint`), enumerable: true },
    },
  ),
) as { id: string; label: string; meters: number; hint: string }[];

export const NOTE_MAX = 80;

export function findLiveActivity(id: string | null | undefined) {
  return liveActivities.find((a) => a.id === id) ?? null;
}

/**
 * Category catalogs: `value` is the persisted identity (existing rows store the
 * Russian string), `label` is the localized display text. No migration needed.
 */
function category(kind: "communityCategory" | "placeCategory", key: string, value: string) {
  return Object.defineProperty({ id: key, value }, "label", {
    get: () => tSys(`catalog.${kind}.${key}`),
    enumerable: true,
  }) as { id: string; value: string; label: string };
}

export const communityCategories = [
  category("communityCategory", "sport", "Спорт"),
  category("communityCategory", "startups", "Стартапы"),
  category("communityCategory", "creative", "Творчество"),
  category("communityCategory", "music", "Музыка"),
  category("communityCategory", "food", "Еда"),
  category("communityCategory", "travel", "Путешествия"),
  category("communityCategory", "tech", "Технологии"),
  category("communityCategory", "health", "Здоровье"),
];

export const placeCategories = [
  category("placeCategory", "cafe", "Кафе"),
  category("placeCategory", "bar", "Бар"),
  category("placeCategory", "restaurant", "Ресторан"),
  category("placeCategory", "coworking", "Коворкинг"),
  category("placeCategory", "sport", "Спорт"),
  category("placeCategory", "studio", "Студия"),
  category("placeCategory", "shop", "Магазин"),
  category("placeCategory", "other", "Другое"),
];

/**
 * Localized display text for a persisted category value.
 *
 * Rows written by older builds stored the *translated* text (RU today, EN for
 * anyone who created content while English was selected), so legacy values are
 * matched against every locale before falling back to the raw string. User
 * content (free-text categories) is returned untouched.
 */
export function categoryLabel(value: string | null | undefined): string {
  if (!value) return "";
  const needle = value.trim().toLowerCase();

  const catalogMatch = [...communityCategories, ...placeCategories].find(
    (c) =>
      c.value.toLowerCase() === needle ||
      c.id === needle ||
      LOCALES.some(
        (locale) =>
          translate(
            locale,
            `catalog.${communityCategories.includes(c) ? "communityCategory" : "placeCategory"}.${c.id}`,
          ).toLowerCase() === needle,
      ),
  );
  if (catalogMatch) return catalogMatch.label;

  const liveMatch = liveActivities.find(
    (a) =>
      a.id === needle ||
      LOCALES.some((locale) => translate(locale, `catalog.live.${a.id}`).toLowerCase() === needle),
  );
  if (liveMatch) return liveMatch.label;

  return value;
}
