/**
 * Central product policy — anti-spam and scale limits live here, never inline
 * in components. Values stay conservative for the MVP; making them configurable
 * later means changing this file (or reading it from the backend) only.
 */
export const policy = {
  live: {
    /** One active Live Intent per user: publishing deactivates the previous one. */
    maxActivePerUser: 1,
    /** Hard ceiling for a Live Intent duration. */
    maxMinutes: 12 * 60,
  },
  meetings: {
    /** Active meeting proposals a user may have in flight. */
    maxActiveProposals: 5,
  },
  social: {
    /** Minimum gap between two "Hi" requests to the same person, in ms. */
    helloCooldownMs: 60_000,
    /** A pending request expires on the backend; UI keeps the same window. */
    requestTtlHours: 48,
  },
  communities: {
    /** Communities a single user may create (soft, UI-level for now). */
    maxOwnedPerUser: 10,
  },
  map: {
    /** Query ceilings so the map never pulls unbounded datasets. */
    liveLimit: 60,
    eventLimit: 40,
    communityLimit: 24,
    placeLimit: 24,
    /** How far from the active city centre an entity still belongs to the view. */
    cityRadiusM: 60_000,
  },
} as const;

export type Policy = typeof policy;
