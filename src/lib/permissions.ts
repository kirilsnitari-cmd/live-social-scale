/**
 * Community permissions — one place that answers "may this member do X?".
 *
 * The database currently stores `community_members.role` as
 * `owner | admin | member`. The product vocabulary is
 * `owner | host | moderator | member`, so this module maps the stored values
 * onto the conceptual roles without a risky migration: today `admin` covers
 * both host and moderator duties. When the schema gains real `host` /
 * `moderator` values, only `toCommunityRole` needs to change — every call site
 * already asks the capability questions below instead of comparing strings.
 */
import { lazyLabels } from "@/i18n";

export type StoredCommunityRole = "owner" | "admin" | "member";
export type CommunityRole = "owner" | "host" | "moderator" | "member";

export function toCommunityRole(role: string | null | undefined): CommunityRole {
  if (role === "owner") return "owner";
  // `admin` is today's manager role: it maps to host (its most visible duty).
  if (role === "admin" || role === "host") return "host";
  if (role === "moderator") return "moderator";
  return "member";
}

/** Role of a viewer inside one specific community (scoped, never global). */
export function communityRoleFor(input: {
  userId: string | null | undefined;
  ownerId: string | null | undefined;
  membershipRole?: string | null;
  membershipStatus?: string | null;
}): CommunityRole | null {
  const { userId, ownerId, membershipRole, membershipStatus } = input;
  if (!userId) return null;
  if (ownerId && ownerId === userId) return "owner";
  if (membershipStatus && membershipStatus !== "member") return null;
  if (!membershipRole) return null;
  return toCommunityRole(membershipRole);
}

/**
 * Backend truth: `private.can_manage_community` accepts owner + `host`/`admin`
 * members, so hosts may publish and manage community events. Everything that
 * touches identity, roles, membership review or deletion stays owner-only,
 * because the RPCs (`set_community_role`, `respond_community_request`,
 * `remove_community_member`) check ownership explicitly.
 */
const managers: CommunityRole[] = ["owner"];

export const can = {
  /** Edit community identity, cover, visibility. */
  editCommunity: (role: CommunityRole | null) => role === "owner",
  /** Deleting a community is owner-only and re-checked by RLS. */
  deleteCommunity: (role: CommunityRole | null) => role === "owner",
  /** Transfer ownership / delete the community. */
  transferOwnership: (role: CommunityRole | null) => role === "owner",
  /**
   * Publish an official community event.
   * Backend truth: `private.can_manage_community` accepts owner, host, admin.
   */
  createCommunityEvent: (role: CommunityRole | null) => role === "owner" || role === "host",
  /** Accept or reject join requests (RPC: owner only). */
  reviewJoinRequests: (role: CommunityRole | null) => Boolean(role && managers.includes(role)),
  /** Remove members, moderate content (RPC: owner only). */
  moderateMembers: (role: CommunityRole | null) => Boolean(role && managers.includes(role)),
  /** Publish a member Live Intent scoped to this community (approved members). */
  goLiveInCommunity: (role: CommunityRole | null) => Boolean(role),
} as const;

export const communityRoleLabel = lazyLabels<CommunityRole>({
  owner: "status.role.owner",
  host: "status.role.host",
  moderator: "status.role.moderator",
  member: "status.role.member",
});
