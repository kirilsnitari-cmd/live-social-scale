import { tSys } from "@/i18n";

/**
 * Interest catalog for onboarding and profile matching.
 * Ids are the stable persisted identity; labels are localized on read.
 */
const INTEREST_IDS = [
  "tennis",
  "running",
  "gym",
  "coffee",
  "food",
  "nightlife",
  "music",
  "art",
  "startups",
  "networking",
  "surf",
  "yoga",
  "travel",
  "cinema",
  "books",
  "pets",
] as const;

export const interests: { id: string; label: string }[] = INTEREST_IDS.map((id) =>
  Object.defineProperty({ id }, "label", {
    get: () => tSys(`catalog.interest.${id}`),
    enumerable: true,
  }),
) as { id: string; label: string }[];

export function interestLabel(id: string): string {
  return (INTEREST_IDS as readonly string[]).includes(id) ? tSys(`catalog.interest.${id}`) : id;
}
