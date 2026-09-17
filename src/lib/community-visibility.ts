import { lazyLabels } from "@/i18n";

/**
 * Community access — two independent settings, exactly as stored.
 *
 * `discoverability` answers "may outsiders find this community?" and
 * `join_policy` answers "how does somebody become a member?". They never imply
 * each other: a community can be visible in city discovery and still require an
 * invitation, and a link-only community can be joined by anyone who has the URL.
 *
 * The legacy `visibility` enum (`public | private`) is now a *derived* content
 * flag maintained by a database trigger: content is open only while anyone may
 * join. Every existing RLS policy keeps reading it, so nothing about protected
 * members/events/live activity changed.
 */
export type Discoverability = "visible_in_city" | "only_by_link";
export type JoinPolicy = "open" | "approval_required" | "invite_only";

export type CommunityAccess = {
  discoverability: Discoverability;
  joinPolicy: JoinPolicy;
  /** What outsiders may read: full page, or safe teaser only. */
  contentVisibility: "public" | "teaser";
};

export function discoverabilityOf(value: string | null | undefined): Discoverability {
  return value === "only_by_link" ? "only_by_link" : "visible_in_city";
}

export function joinPolicyOf(value: string | null | undefined): JoinPolicy {
  if (value === "approval_required" || value === "invite_only") return value;
  return "open";
}

export function communityAccess(input: {
  discoverability?: string | null;
  join_policy?: string | null;
  /** Legacy fallback for rows read before the columns were selected. */
  visibility?: string | null;
}): CommunityAccess {
  const legacyPrivate = input.visibility === "private";
  const joinPolicy = input.join_policy
    ? joinPolicyOf(input.join_policy)
    : legacyPrivate
      ? "approval_required"
      : "open";
  const discoverability = input.discoverability
    ? discoverabilityOf(input.discoverability)
    : legacyPrivate
      ? "only_by_link"
      : "visible_in_city";
  return {
    discoverability,
    joinPolicy,
    contentVisibility: joinPolicy === "open" ? "public" : "teaser",
  };
}

/** Member activity (live intents, attendee lists) is members-only when closed. */
export function canSeeMemberActivity(input: {
  visibility?: string | null;
  join_policy?: string | null;
  discoverability?: string | null;
  isMember: boolean;
}): boolean {
  return input.isMember || communityAccess(input).contentVisibility === "public";
}

export const discoverabilityLabel = lazyLabels<Discoverability>({
  visible_in_city: "access.visibleInCity",
  only_by_link: "access.onlyByLink",
});

export const joinPolicyLabel = lazyLabels<JoinPolicy>({
  open: "access.joinOpen",
  approval_required: "access.joinApproval",
  invite_only: "access.joinInvite",
});
