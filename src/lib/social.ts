/**
 * Social connection loop: Hi / Join requests, mutual connections and the
 * minimal real-time chat that unlocks once both sides agreed.
 *
 * Exact live coordinates never leave the database — a meeting point exists
 * only when one of the connected users deliberately shares it.
 */
import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";
import { lazyLabels } from "@/i18n";
import { markHiActionRead, markMeetingActionRead } from "@/lib/notifications";
import { emptyActionableState, type ActionableState } from "@/lib/notification-triage";

export type RequestKind = "hi" | "join";
export type RequestStatus = "pending" | "accepted" | "declined" | "cancelled" | "expired";

export type PeerProfile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  avatar: string | null;
  bio: string | null;
  interests: string[];
  /** Development simulator citizen — surfaces must show a "Демо" badge. */
  is_demo: boolean;
};

export type ConnectionRequest = {
  id: string;
  sender_id: string;
  recipient_id: string;
  kind: RequestKind;
  status: RequestStatus;
  live_status_id: string | null;
  message: string | null;
  created_at: string;
  expires_at: string;
  peer: PeerProfile | null;
  direction: "incoming" | "outgoing";
};

export type MeetingStatus = "none" | "proposed" | "accepted" | "declined" | "completed";

export type Connection = {
  id: string;
  user_a: string;
  user_b: string;
  meeting_label: string | null;
  meeting_lat: number | null;
  meeting_lng: number | null;
  meeting_shared_by: string | null;
  meeting_status: MeetingStatus;
  meeting_at: string | null;
  meeting_proposed_by: string | null;
  /**
   * Pending change against an already confirmed meeting. Both participants may
   * suggest one; the confirmed meeting above stays authoritative until the
   * other side accepts.
   */
  proposal_label: string | null;
  proposal_at: string | null;
  proposal_lat: number | null;
  proposal_lng: number | null;
  proposal_by: string | null;
  meetings_completed: number;
  is_permanent: boolean;
  last_message_at: string | null;
  created_at: string;
  peer: PeerProfile | null;
};

export type ChatMessage = {
  id: string;
  connection_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

const PROFILE_COLUMNS = "id, display_name, avatar_url, bio, interests, is_demo";

async function loadPeers(ids: string[]): Promise<Map<string, PeerProfile>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).in("id", unique);
  if (error) throw error;
  const avatars = await resolveAvatars((data ?? []).map((p) => p.avatar_url));
  return new Map(
    (data ?? []).map((p) => [
      p.id,
      {
        id: p.id,
        display_name: p.display_name,
        avatar_url: p.avatar_url,
        avatar: (p.avatar_url ? avatars.get(p.avatar_url) : null) ?? null,
        bio: p.bio,
        interests: p.interests ?? [],
        is_demo: Boolean(p.is_demo),
      } satisfies PeerProfile,
    ]),
  );
}

/** Everything the inbox needs: incoming, outgoing and accepted connections. */
export function useInbox(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["inbox", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [requests, connections] = await Promise.all([
        supabase
          .from("connection_requests")
          .select(
            "id, sender_id, recipient_id, kind, status, live_status_id, message, created_at, expires_at",
          )
          .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
          .order("created_at", { ascending: false })
          .limit(60),
        supabase
          .from("connections")
          .select(
            "id, user_a, user_b, meeting_label, meeting_lat, meeting_lng, meeting_shared_by, meeting_status, meeting_at, meeting_proposed_by, proposal_label, proposal_at, proposal_lat, proposal_lng, proposal_by, meetings_completed, is_permanent, last_message_at, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(60),
      ]);
      if (requests.error) throw requests.error;
      if (connections.error) throw connections.error;

      const peerIds = [
        ...(requests.data ?? []).map((r) =>
          r.sender_id === userId ? r.recipient_id : r.sender_id,
        ),
        ...(connections.data ?? []).map((c) => (c.user_a === userId ? c.user_b : c.user_a)),
      ];
      const peers = await loadPeers(peerIds);

      const all: ConnectionRequest[] = (requests.data ?? []).map((r) => ({
        ...r,
        kind: r.kind as RequestKind,
        status: r.status as RequestStatus,
        direction: r.sender_id === userId ? "outgoing" : "incoming",
        peer: peers.get(r.sender_id === userId ? r.recipient_id : r.sender_id) ?? null,
      }));

      return {
        incoming: all.filter((r) => r.direction === "incoming" && r.status === "pending"),
        outgoing: all.filter((r) => r.direction === "outgoing" && r.status === "pending"),
        history: all.filter((r) => r.status !== "pending"),
        connections: (connections.data ?? []).map((c) => ({
          ...c,
          peer: peers.get(c.user_a === userId ? c.user_b : c.user_a) ?? null,
        })) as Connection[],
      };
    },
  });
}

/** Action-required badge for the bottom navigation: incoming requests
 *  plus incoming meetup proposals — the same sources as Meetings →
 *  Requires Action. It clears only when the user resolves the item. */
export function usePendingCount(userId: string | null | undefined) {
  const inbox = useInbox(userId);
  useRealtimeInbox(userId);
  const data = inbox.data;
  if (!data) return 0;
  const proposals = data.connections.filter(
    (c) =>
      (c.meeting_status === "proposed" && c.meeting_proposed_by !== userId) ||
      (c.proposal_by != null && c.proposal_by !== userId),
  ).length;
  return data.incoming.length + proposals;
}

/** Keeps the inbox fresh without polling. */
export function useRealtimeInbox(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    // Unique topic per hook instance: several components subscribe at once
    // and Supabase refuses new listeners on an already-subscribed channel.
    const channel = supabase
      .channel(`inbox-${userId}-${Math.random().toString(36).slice(2, 8)}`)

      .on("postgres_changes", { event: "*", schema: "public", table: "connection_requests" }, () =>
        queryClient.invalidateQueries({ queryKey: ["inbox", userId] }),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "connections" }, () =>
        queryClient.invalidateQueries({ queryKey: ["inbox", userId] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, userId]);
}

/** Existing connection with a given peer, if the pair already matched. */
export function useConnectionWith(userId: string | null | undefined, peerId?: string | null) {
  const inbox = useInbox(userId);
  return useMemo(
    () =>
      peerId
        ? (inbox.data?.connections.find((c) => c.user_a === peerId || c.user_b === peerId) ?? null)
        : null,
    [inbox.data, peerId],
  );
}

export function usePendingWith(userId: string | null | undefined, peerId?: string | null) {
  const inbox = useInbox(userId);
  return useMemo(() => {
    if (!peerId || !inbox.data) return null;
    return (
      inbox.data.outgoing.find((r) => r.recipient_id === peerId) ??
      inbox.data.incoming.find((r) => r.sender_id === peerId) ??
      null
    );
  }, [inbox.data, peerId]);
}

export function useSendRequest(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      recipient: string;
      kind: RequestKind;
      liveStatusId?: string | null;
      message?: string | null;
    }) => {
      const { data, error } = await supabase.rpc("send_connection_request", {
        _recipient: input.recipient,
        _kind: input.kind,
        _live_status_id: input.liveStatusId ?? undefined,
        _message: input.message ?? undefined,
      });
      if (error) throw error;
      return data as unknown as { id: string; status: RequestStatus };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["inbox", userId] }),
  });
}

export function useRespondRequest(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; status: "accepted" | "declined" | "cancelled" }) => {
      const { data, error } = await supabase.rpc("respond_connection_request", {
        _id: input.id,
        _status: input.status,
      });
      if (error) throw error;
      // The durable notification stays in history, but it is no longer an
      // unanswered action once the user responded.
      await markHiActionRead(input.id);
      return data as unknown as { id: string; status: RequestStatus };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inbox", userId] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/** Ids the current user has blocked — drives the "blocked" interaction state. */
export function useBlockedIds(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["blocks", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("blocks")
        .select("blocked_id")
        .eq("blocker_id", userId!);
      if (error) throw error;
      return (data ?? []).map((row) => row.blocked_id);
    },
  });
}

export function useBlockUser(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (peerId: string) => {
      const { error } = await supabase
        .from("blocks")
        .insert({ blocker_id: userId!, blocked_id: peerId });
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inbox", userId] });
      void queryClient.invalidateQueries({ queryKey: ["blocks", userId] });
    },
  });
}

export function useUnblockUser(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (peerId: string) => {
      const { error } = await supabase
        .from("blocks")
        .delete()
        .eq("blocker_id", userId!)
        .eq("blocked_id", peerId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inbox", userId] });
      void queryClient.invalidateQueries({ queryKey: ["blocks", userId] });
    },
  });
}

export function useReportUser(userId: string | null | undefined) {
  return useMutation({
    mutationFn: async (input: { peerId: string; reason: string; details?: string }) => {
      const { error } = await supabase.from("reports").insert({
        reporter_id: userId!,
        reported_id: input.peerId,
        reason: input.reason,
        details: input.details ?? null,
      });
      if (error) throw error;
    },
  });
}

/** Chat thread + realtime subscription for a single connection. */
export function useChat(connectionId: string) {
  const queryClient = useQueryClient();
  const key = ["chat", connectionId];

  const messages = useQuery({
    queryKey: key,
    queryFn: async (): Promise<ChatMessage[]> => {
      const { data, error } = await supabase
        .from("messages")
        .select("id, connection_id, sender_id, body, created_at")
        .eq("connection_id", connectionId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel(`chat-${connectionId}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `connection_id=eq.${connectionId}`,
        },
        (payload) => {
          const next = payload.new as ChatMessage;
          queryClient.setQueryData<ChatMessage[]>(key, (prev) =>
            prev?.some((m) => m.id === next.id) ? prev : [...(prev ?? []), next],
          );
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionId, queryClient]);

  const send = useMutation({
    mutationFn: async (input: { body: string; senderId: string }) => {
      const body = input.body.trim().slice(0, 2000);
      if (!body) return;
      const { error } = await supabase
        .from("messages")
        .insert({ connection_id: connectionId, sender_id: input.senderId, body });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return { messages, send };
}

/** Propose a meeting point (and optional time) inside an existing connection. */
export function useProposeMeeting(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      connectionId: string;
      label: string;
      at?: string | null;
      lat?: number | null;
      lng?: number | null;
    }) => {
      const { error } = await supabase.rpc("propose_meeting", {
        _connection_id: input.connectionId,
        _label: input.label,
        _at: input.at ?? undefined,
        _lat: input.lat ?? undefined,
        _lng: input.lng ?? undefined,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["inbox", userId] }),
  });
}

/** Accept, decline or complete a proposed meeting. */
export function useRespondMeeting(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { connectionId: string; status: MeetingStatus }) => {
      const { error } = await supabase.rpc("respond_meeting", {
        _connection_id: input.connectionId,
        _status: input.status,
      });
      if (error) throw error;
      await markMeetingActionRead(input.connectionId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inbox", userId] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/** Turn a one-off match into a permanent connection. */
export function useMakePermanent(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (connectionId: string) => {
      const { error } = await supabase.rpc("make_connection_permanent", {
        _connection_id: connectionId,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["inbox", userId] }),
  });
}

export function useShareMeetingPoint(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      connectionId: string;
      label: string;
      lat?: number | null;
      lng?: number | null;
    }) => {
      const { error } = await supabase
        .from("connections")
        .update({
          meeting_label: input.label.trim().slice(0, 160),
          meeting_lat: input.lat ?? null,
          meeting_lng: input.lng ?? null,
          meeting_shared_by: userId!,
        })
        .eq("id", input.connectionId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["inbox", userId] }),
  });
}

export const requestStatusLabel = lazyLabels<RequestStatus>({
  pending: "status.requestStatus.pending",
  accepted: "status.requestStatus.accepted",
  declined: "status.requestStatus.declined",
  cancelled: "status.requestStatus.cancelled",
  expired: "status.requestStatus.expired",
});

export const requestKindLabel = lazyLabels<RequestKind>({
  hi: "status.requestKind.hi",
  join: "status.requestKind.join",
});

/**
 * Current action state for notification triage: which meeting proposals, change
 * proposals and Hi requests still await THIS user. Same source as Requires
 * Action, so the bell can never disagree with the Meetings screen.
 */
export function useActionableState(userId: string | null | undefined): ActionableState {
  const inbox = useInbox(userId);
  useRealtimeInbox(userId);
  return useMemo(() => {
    const data = inbox.data;
    if (!data || !userId) return emptyActionableState;
    const meetingConnectionIds = new Set<string>();
    const changeConnectionIds = new Set<string>();
    for (const c of data.connections) {
      if (c.meeting_status === "proposed" && c.meeting_proposed_by !== userId) {
        meetingConnectionIds.add(c.id);
      }
      if (c.proposal_by != null && c.proposal_by !== userId) changeConnectionIds.add(c.id);
    }
    return {
      meetingConnectionIds,
      changeConnectionIds,
      pendingHiRequestIds: new Set(
        data.incoming.filter((r) => r.kind === "hi").map((r) => r.id),
      ),
    };
  }, [inbox.data, userId]);
}
