import { lazyLabels } from "@/i18n";

/**
 * Community visibility, split into the three concepts the product needs.
 *
 * The database keeps a single `visibility` enum (`public | private`). Rather
 * than migrate now, this module derives the three real dimensions from it so UI
 * and queries stop treating "private" as "invisible":
 *
 * - discoverability: may outsiders find the community at all?
 * - joinPolicy:      open | request | invite
 * - contentVisibility: what outsiders see (teaser vs members-only vs private)
 *
 * Server reality today: a private community row is readable only by its owner
 * and its approved members (RLS), and the public share RPCs return public
 * communities only. So a private community is NOT discoverable by outsiders —
 * the teaser experience is deferred to Pass 2 (a definer teaser RPC).
 */
export type StoredVisibility = "public" | "private";

export type CommunityVisibilityModel = {
  discoverable: boolean;
  joinPolicy: "open" | "request" | "invite";
  contentVisibility: "public" | "teaser" | "members";
};

export function communityVisibility(
  visibility: string | null | undefined,
): CommunityVisibilityModel {
  if (visibility === "private") {
    return { discoverable: false, joinPolicy: "request", contentVisibility: "members" };
  }
  return { discoverable: true, joinPolicy: "open", contentVisibility: "public" };
}

/** Member activity (live intents, attendee lists) is members-only when private. */
export function canSeeMemberActivity(input: {
  visibility: string | null | undefined;
  isMember: boolean;
}): boolean {
  return input.isMember || communityVisibility(input.visibility).contentVisibility === "public";
}

export const joinPolicyLabel: Record<CommunityVisibilityModel["joinPolicy"], string> = lazyLabels({
  open: "sys.joinPolicy.open",
  request: "sys.joinPolicy.request",
  invite: "sys.joinPolicy.invite",
});
