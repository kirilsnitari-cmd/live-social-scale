/**
 * Single source of truth for the relationship state machine.
 *
 * Every surface that shows another user (map sheet, meetings, meeting card)
 * asks this resolver what the most important next action is, instead of
 * rendering static buttons. The primary CTA row is always present —
 * Share / Block / Report are separate, low-emphasis controls and must
 * never take its place.
 */
import { systemIntlLocale, tSys } from "@/i18n";
import type { Connection, ConnectionRequest } from "@/lib/social";

export type InteractionState =
  | "no_relationship"
  | "outgoing_pending"
  | "join_request_pending"
  | "incoming_hi"
  | "mutual_connection"
  | "meeting_awaiting_peer"
  | "meeting_proposed"
  | "meeting_accepted"
  | "meeting_completed"
  | "meeting_change_proposed"
  | "meeting_change_awaiting"
  | "blocked";

export type ActionId =
  | "say_hi"
  | "join"
  | "cancel_request"
  | "hi_back"
  | "decline_request"
  | "view_profile"
  | "propose_meeting"
  | "coordinate"
  | "cancel_meeting"
  | "accept_meeting"
  | "decline_meeting"
  | "propose_change"
  | "accept_change"
  | "decline_change"
  | "navigate"
  | "meet_again"
  | "make_permanent"
  | "mark_completed"
  | "open_meeting"
  | "unblock"
  | "report";

export type ActionDescriptor = {
  id: ActionId;
  label: string;
  tone: "live" | "social" | "ghost";
  /** Rendered but non-interactive (pure status pill, e.g. "Waiting for response"). */
  disabled?: boolean;
};

export type InteractionResolution = {
  state: InteractionState;
  /** Short human explanation of where the relationship stands. */
  status: string;
  primary: ActionDescriptor;
  secondary: ActionDescriptor | null;
  /** Low-emphasis actions (decline / cancel meeting / keep contact). */
  tertiary: ActionDescriptor[];
  /**
   * Temporary Meeting Coordination panel: available only while a meeting is
   * proposed or confirmed, and gone as soon as it ends. There is no chat.
   */
  coordinationOpen: boolean;
  /** Meeting details worth surfacing, when there are any. */

  meeting: {
    label: string | null;
    at: string | null;
    lat: number | null;
    lng: number | null;
  } | null;
  /**
   * A change to time and/or place suggested by one participant against a
   * confirmed meeting. Both sides may suggest; only the other side decides.
   */
  pendingChange: {
    label: string | null;
    at: string | null;
    lat: number | null;
    lng: number | null;
    byMe: boolean;
  } | null;
  /** True only when an exact agreed point exists — Directions needs this. */
  hasExactPoint: boolean;
};

const A = (
  id: ActionId,
  label: string,
  tone: ActionDescriptor["tone"],
  disabled = false,
): ActionDescriptor => ({ id, label, tone, disabled });

export function resolveInteraction(input: {
  meId: string | null | undefined;
  connection: Connection | null;
  pending: ConnectionRequest | null;
  isBlocked?: boolean;
}): InteractionResolution {
  const { meId, connection, pending, isBlocked } = input;

  if (isBlocked) {
    return {
      state: "blocked",
      status: tSys("interaction.status.blocked"),
      primary: A("unblock", tSys("interaction.action.unblock"), "social"),
      secondary: A("report", tSys("interaction.action.report"), "ghost"),
      tertiary: [],
      coordinationOpen: false,
      meeting: null,
      pendingChange: null,
      hasExactPoint: false,
    };
  }

  const meeting = connection
    ? {
        label: connection.meeting_label,
        at: connection.meeting_at,
        lat: connection.meeting_lat,
        lng: connection.meeting_lng,
      }
    : null;
  const hasExactPoint = Boolean(
    connection && connection.meeting_lat != null && connection.meeting_lng != null,
  );

  if (!connection) {
    if (pending?.direction === "outgoing") {
      const isJoin = pending.kind === "join";
      return {
        state: isJoin ? "join_request_pending" : "outgoing_pending",
        status: isJoin ? tSys("interaction.status.joinSent") : tSys("interaction.status.hiSent"),
        primary: A("cancel_request", tSys("interaction.action.waiting"), "ghost", true),
        secondary: A("cancel_request", tSys("interaction.action.cancelRequest"), "ghost"),
        tertiary: [],
        coordinationOpen: false,
        meeting: null,
        pendingChange: null,
        hasExactPoint: false,
      };
    }
    if (pending?.direction === "incoming") {
      const isJoin = pending.kind === "join";
      return {
        state: isJoin ? "join_request_pending" : "incoming_hi",
        status: isJoin
          ? tSys("interaction.status.joinIncoming")
          : tSys("interaction.status.hiIncoming"),
        primary: A(
          "hi_back",
          isJoin ? tSys("interaction.action.accept") : tSys("interaction.action.hiBack"),
          "live",
        ),
        secondary: A("view_profile", tSys("interaction.action.profile"), "social"),
        tertiary: [A("decline_request", tSys("interaction.action.decline"), "ghost")],
        coordinationOpen: false,
        meeting: null,
        pendingChange: null,
        hasExactPoint: false,
      };
    }
    return {
      state: "no_relationship",
      status: tSys("interaction.status.none"),
      primary: A("say_hi", tSys("interaction.action.sayHi"), "live"),
      secondary: A("join", tSys("interaction.action.join"), "social"),
      tertiary: [],
      coordinationOpen: false,
      meeting: null,
      pendingChange: null,
      hasExactPoint: false,
    };
  }

  const status = connection.meeting_status;
  const proposedByMe = connection.meeting_proposed_by === meId;
  const pendingChange = connection.proposal_by
    ? {
        label: connection.proposal_label,
        at: connection.proposal_at,
        lat: connection.proposal_lat,
        lng: connection.proposal_lng,
        byMe: connection.proposal_by === meId,
      }
    : null;

  // A change suggested against a confirmed meeting. Both participants have the
  // same rights here: whoever did not suggest it decides.
  if (status === "accepted" && pendingChange) {
    if (pendingChange.byMe) {
      return {
        state: "meeting_change_awaiting",
        status: tSys("interaction.status.changeAwaiting"),
        primary: A("open_meeting", tSys("interaction.action.meetingCard"), "social"),
        secondary: null,
        tertiary: [
          A("decline_change", tSys("interaction.action.withdrawChange"), "ghost"),
          A("coordinate", tSys("interaction.action.coordinate"), "ghost"),
        ],
        coordinationOpen: true,
        meeting,
        pendingChange,
        hasExactPoint,
      };
    }
    return {
      state: "meeting_change_proposed",
      status: tSys("interaction.status.changeProposed"),
      primary: A("accept_change", tSys("interaction.action.acceptChange"), "live"),
      secondary: A("propose_change", tSys("interaction.action.suggestOther"), "social"),
      tertiary: [
        A("decline_change", tSys("interaction.action.keepCurrent"), "ghost"),
        A("coordinate", tSys("interaction.action.coordinate"), "ghost"),
      ],
      coordinationOpen: true,
      meeting,
      pendingChange,
      hasExactPoint,
    };
  }

  if (status === "proposed" && proposedByMe) {
    return {
      state: "meeting_awaiting_peer",
      status: tSys("interaction.status.awaitingPeer"),
      primary: A("open_meeting", tSys("interaction.action.meetingCard"), "social"),
      secondary: A("propose_change", tSys("interaction.action.editProposal"), "social"),
      tertiary: [
        A("cancel_meeting", tSys("interaction.action.cancelInvite"), "ghost"),
        A("coordinate", tSys("interaction.action.coordinate"), "ghost"),
      ],
      coordinationOpen: true,
      meeting,
      pendingChange: null,
      hasExactPoint,
    };
  }

  if (status === "proposed") {
    return {
      state: "meeting_proposed",
      status: tSys("interaction.status.proposed"),
      primary: A("accept_meeting", tSys("interaction.action.acceptInvite"), "live"),
      secondary: A("propose_change", tSys("interaction.action.suggestOther"), "social"),
      tertiary: [
        A("open_meeting", tSys("interaction.action.details"), "ghost"),
        A("coordinate", tSys("interaction.action.coordinate"), "ghost"),
        A("decline_meeting", tSys("interaction.action.decline"), "ghost"),
      ],
      coordinationOpen: true,
      meeting,
      pendingChange: null,
      hasExactPoint,
    };
  }

  if (status === "accepted") {
    return {
      state: "meeting_accepted",
      status: hasExactPoint
        ? tSys("interaction.status.accepted")
        : tSys("interaction.status.acceptedNoPoint"),
      primary: hasExactPoint
        ? A("navigate", tSys("interaction.action.route"), "live")
        : A("propose_change", tSys("interaction.action.setExactPoint"), "live"),
      secondary: A("open_meeting", tSys("interaction.action.meetingCard"), "social"),
      tertiary: [
        A("propose_change", tSys("interaction.action.changeTimePlace"), "ghost"),
        A("coordinate", tSys("interaction.action.coordinate"), "ghost"),
        A("mark_completed", tSys("interaction.action.markMet"), "ghost"),
      ],
      coordinationOpen: true,
      meeting,
      pendingChange: null,
      hasExactPoint,
    };
  }

  if (status === "completed") {
    return {
      state: "meeting_completed",
      status: connection.is_permanent
        ? tSys("interaction.status.permanent")
        : tSys("interaction.status.completedCount", { count: connection.meetings_completed }),
      primary: A("meet_again", tSys("interaction.action.meetAgain"), "live"),
      secondary: A("open_meeting", tSys("interaction.action.history"), "social"),
      tertiary: connection.is_permanent
        ? []
        : [A("make_permanent", tSys("interaction.action.keepContact"), "ghost")],
      coordinationOpen: false,
      meeting,
      pendingChange: null,
      hasExactPoint,
    };
  }

  return {
    state: "mutual_connection",
    status:
      status === "declined"
        ? tSys("interaction.status.declined")
        : tSys("interaction.status.mutual"),
    primary: A("propose_meeting", tSys("interaction.action.proposeMeeting"), "live"),
    secondary: A("view_profile", tSys("interaction.action.profile"), "social"),
    tertiary: [],
    coordinationOpen: false,
    meeting: status === "declined" ? null : meeting,
    pendingChange: null,
    hasExactPoint: status === "declined" ? false : hasExactPoint,
  };
}


export function formatMeetingTime(at: string | null | undefined): string | null {
  if (!at) return null;
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(systemIntlLocale(), {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
