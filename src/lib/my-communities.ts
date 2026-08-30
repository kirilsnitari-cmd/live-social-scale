/**
 * The user's OWN community collection — one canonical personal source.
 *
 * Profile previewed only `community_members` rows, which silently omitted a
 * community the user owns if its owner membership row was ever missing, while
 * "View all" jumped to city discovery — a different list with different rules.
 * This module is the single answer to "which communities are mine": ownership
 * UNION membership, deduped, roles preserved, pending requests included, and
 * ended relationships (left / removed / declined) excluded.
 *
 * The key stays under the `"communities"` prefix so existing targeted and
 * realtime invalidations keep refreshing it without new plumbing.
 */
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type MyCommunityRelation = "owner" | "host" | "admin" | "member" | "pending";

export type MyCommunityRow = {
  id: string;
  name: string;
  slug: string | null;
  category: string | null;
  member_count: number;
  relation: MyCommunityRelation;
  /** Ownership/membership start, newest first — deterministic ordering. */
  since: string;
};

export const myCommunityCollectionKey = (userId: string | null | undefined) => [
  "communities",
  "mine",
  "collection",
  userId ?? null,
];

const COLUMNS = "id, name, slug, category, member_count, created_at";

export function useMyCommunityCollection(userId: string | null | undefined) {
  return useQuery({
    queryKey: myCommunityCollectionKey(userId),
    enabled: Boolean(userId),
    staleTime: 20_000,
    queryFn: async (): Promise<MyCommunityRow[]> => {
      const [owned, memberships] = await Promise.all([
        supabase.from("communities").select(COLUMNS).eq("owner_id", userId!),
        supabase
          .from("community_members")
          .select("community_id, role, status, created_at")
          .eq("user_id", userId!)
          .in("status", ["member", "pending"]),
      ]);
      if (owned.error) throw owned.error;
      if (memberships.error) throw memberships.error;

      const membershipRows = memberships.data ?? [];
      const memberIds = membershipRows.map((m) => m.community_id);
      const joined = memberIds.length
        ? ((await supabase.from("communities").select(COLUMNS).in("id", memberIds)).data ?? [])
        : [];

      const ownedIds = new Set((owned.data ?? []).map((c) => c.id));
      const byId = new Map<string, MyCommunityRow>();

      const relationOf = (role: string, status: string): MyCommunityRelation =>
        status === "pending"
          ? "pending"
          : role === "owner"
            ? "owner"
            : role === "host"
              ? "host"
              : role === "admin"
                ? "admin"
                : "member";

      for (const row of [...(owned.data ?? []), ...joined]) {
        const membership = membershipRows.find((m) => m.community_id === row.id);
        // Ownership always wins over whatever the membership row says.
        const relation = ownedIds.has(row.id)
          ? "owner"
          : relationOf(membership?.role ?? "member", membership?.status ?? "member");
        byId.set(row.id, {
          id: row.id,
          name: row.name,
          slug: row.slug ?? null,
          category: row.category ?? null,
          member_count: row.member_count,
          relation,
          since: membership?.created_at ?? row.created_at,
        });
      }

      return [...byId.values()].sort((a, b) => b.since.localeCompare(a.since));
    },
  });
}

/** Localized badge for the user's relation to a community. */
export function relationLabel(relation: MyCommunityRelation, t: (key: string) => string) {
  switch (relation) {
    case "pending":
      return t("profile.k17");
    case "owner":
      return t("communityActions.k4");
    case "host":
      return t("communityMembersSheet.k4");
    case "admin":
      return t("communityMembersSheet.k3");
    default:
      return t("communityActions.k11");
  }
}
