/**
 * Secure community invitations.
 *
 * Tokens live in a table that is deliberately unreachable through the Data API:
 * every read and write goes through a security-definer RPC that re-checks
 * management rights (owner/host) server-side, so a client can neither forge a
 * `community_id`, nor enumerate tokens, nor grant itself a role. Acceptance is
 * idempotent and always produces an ordinary member.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { communityKey } from "@/lib/participation";

export type CommunityInvite = { token: string; created_at: string; expires_at: string | null };

export type InvitePeek = {
  status: "valid" | "invalid" | "revoked" | "expired" | "missing_community";
  mine?: "member" | "pending" | null;
  community?: {
    id: string;
    slug: string | null;
    name: string;
    description: string | null;
    category: string | null;
    city: string | null;
    cover_url: string | null;
    member_count: number;
  };
};

export const inviteKey = (communityId: string | null | undefined) => [
  "community",
  communityId ?? null,
  "invite",
];

/** Manager-only: the current active invitation, if one exists. */
export function useCommunityInvite(communityId: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: inviteKey(communityId),
    enabled: Boolean(communityId) && enabled,
    queryFn: async (): Promise<CommunityInvite | null> => {
      const { data, error } = await supabase.rpc("community_invite_get", {
        _community: communityId!,
      });
      if (error) throw error;
      return (data as CommunityInvite | null) ?? null;
    },
  });
}

/** Mint a fresh token; any previous active invitation is revoked server-side. */
export function useCreateCommunityInvite(communityId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<CommunityInvite> => {
      const { data, error } = await supabase.rpc("community_invite_create", {
        _community: communityId!,
      });
      if (error) throw error;
      return data as unknown as CommunityInvite;
    },
    onSuccess: (invite) => queryClient.setQueryData(inviteKey(communityId), invite),
  });
}

export function useRevokeCommunityInvite(communityId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("community_invite_revoke", {
        _community: communityId!,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.setQueryData(inviteKey(communityId), null),
  });
}

/** Landing payload for a token: safe teaser plus my own relationship. */
export function useInvitePeek(token: string, userId: string | null | undefined) {
  return useQuery({
    queryKey: ["invite", token, userId ?? null],
    queryFn: async (): Promise<InvitePeek> => {
      const { data, error } = await supabase.rpc("community_invite_peek", { _token: token });
      if (error) throw error;
      return (data as unknown as InvitePeek) ?? { status: "invalid" };
    },
  });
}

export type AcceptResult = {
  status: "accepted" | "invalid" | "revoked" | "expired" | "missing_community";
  community_id?: string;
  slug?: string | null;
};

export function useAcceptInvite(token: string, userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<AcceptResult> => {
      const { data, error } = await supabase.rpc("community_invite_accept", { _token: token });
      if (error) throw error;
      return data as unknown as AcceptResult;
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["invite", token] });
      void queryClient.invalidateQueries({ queryKey: ["communities"] });
      if (result.community_id) {
        void queryClient.invalidateQueries({
          queryKey: communityKey(result.community_id, userId),
        });
        void queryClient.invalidateQueries({ queryKey: ["community", result.community_id] });
      }
    },
  });
}
