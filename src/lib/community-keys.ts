/**
 * Canonical React Query keys for current-user community/event relationships.
 *
 * One key = one semantic meaning = one result shape. Several hooks used to
 * share `["communities", "mine", userId]` while returning incompatible shapes
 * (membership rows vs. flat picker options), so whichever surface mounted
 * first decided what the other one read — the root cause of Profile showing
 * stale or empty communities. Every key below stays under the `"communities"`
 * / `"events"` prefixes so existing targeted invalidations keep working.
 */

/** Membership rows (+ nested community) powering Profile → My Communities. */
export const myCommunityMembershipsKey = (userId: string | null | undefined) => [
  "communities",
  "mine",
  "memberships",
  userId ?? null,
];

/** Flat community options a user may attach a Live Intent to. */
export const myCommunityChoicesKey = (userId: string | null | undefined) => [
  "communities",
  "mine",
  "choices",
  userId ?? null,
];

/** Communities the user may publish an official event into (owner/host/admin). */
export const myManagedCommunitiesKey = (userId: string | null | undefined) => [
  "communities",
  "managed",
  userId ?? null,
];

/** Overview split of managed vs joined communities. */
export const myCommunitiesOverviewKey = (userId: string | null | undefined) => [
  "communities",
  "overview",
  userId ?? null,
];

/** Event participations powering Profile → My Events. */
export const myEventsKey = (userId: string | null | undefined) => [
  "events",
  "mine",
  userId ?? null,
];
