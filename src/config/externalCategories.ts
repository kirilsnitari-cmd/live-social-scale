/**
 * Category normalization for external event sources.
 *
 * External calendars invent dozens of taxonomy labels ("Musical/opera",
 * "Θρησκευτικά", "Arts & Theatre"). They are all folded into ONE small,
 * closed LiveSocial set — an unknown label becomes `other`, never a new
 * category.
 */
import { tSys } from "@/i18n";

export const EXTERNAL_CATEGORY_IDS = [
  "music",
  "nightlife",
  "sports",
  "fitness",
  "outdoor",
  "wellness",
  "culture",
  "art",
  "festival",
  "food",
  "workshop",
  "networking",
  "community",
  "family",
  "market",
  "other",
] as const;

export type ExternalCategory = (typeof EXTERNAL_CATEGORY_IDS)[number];

export function isExternalCategory(value: string): value is ExternalCategory {
  return (EXTERNAL_CATEGORY_IDS as readonly string[]).includes(value);
}

export function externalCategoryLabel(id: string | null | undefined): string {
  const key = id && isExternalCategory(id) ? id : "other";
  return tSys(`catalog.externalCategory.${key}`);
}

/**
 * Keyword → category. Matched against the source category names, and (only as a
 * fallback) against the event title. Order matters: the first hit wins, so more
 * specific words come first. Greek and Russian keywords are included because
 * the municipality feed is Greek.
 */
export const CATEGORY_KEYWORDS: [ExternalCategory, string[]][] = [
  ["festival", ["festival", "φεστιβάλ", "γιορτ", "carnival", "καρναβάλ", "фестивал"]],
  ["nightlife", ["nightlife", "club night", "dj", "party", "πάρτι", "клуб"]],
  ["music", ["music", "concert", "opera", "μουσικ", "συναυλ", "jazz", "choir", "музык", "концерт"]],
  ["art", ["art", "exhibition", "gallery", "theatre", "theater", "τέχν", "έκθεση", "θέατρ", "выставк"]],
  ["culture", ["cultural", "culture", "heritage", "museum", "religious", "πολιτιστ", "μουσείο", "λογοτεχ"]],
  ["sports", ["sport", "match", "race", "marathon", "tournament", "αγών", "ποδηλατ", "спорт", "турнир"]],
  ["fitness", ["fitness", "gym", "training", "γυμναστ", "фитнес"]],
  ["outdoor", ["hike", "hiking", "walk", "nature", "beach", "cycling", "περίπατ", "φύση", "прогулк"]],
  ["wellness", ["yoga", "wellness", "meditation", "spa", "γιόγκα", "ευεξία", "йога"]],
  ["food", ["food", "wine", "beer", "gastronom", "tasting", "κρασ", "γαστρονομ", "еда", "вино"]],
  ["workshop", ["workshop", "seminar", "lecture", "masterclass", "course", "εργαστήρ", "σεμινάρ", "διάλεξ"]],
  ["networking", ["networking", "business", "conference", "startup", "επιχειρη", "συνέδρι"]],
  ["family", ["family", "kids", "children", "παιδ", "οικογένει", "дет"]],
  ["market", ["market", "bazaar", "fair", "παζάρ", "αγορά", "ярмарк"]],
  ["community", ["community", "volunteer", "public presentation", "κοινότητ", "δημόσια", "εθελοντ"]],
];

/** Normalize any source-provided category/title text into the closed set. */
export function normalizeExternalCategory(
  sourceCategories: (string | null | undefined)[],
  title?: string | null,
): ExternalCategory {
  const haystacks = [
    sourceCategories.filter(Boolean).join(" ").toLowerCase(),
    (title ?? "").toLowerCase(),
  ];
  for (const haystack of haystacks) {
    if (!haystack) continue;
    for (const [category, keywords] of CATEGORY_KEYWORDS)
      if (keywords.some((word) => haystack.includes(word))) return category;
  }
  return "other";
}
