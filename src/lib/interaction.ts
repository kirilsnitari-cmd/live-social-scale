/**
 * Single source of truth for the relationship state machine.
 *
 * Every surface that shows another user (map sheet, meetings, meeting card)
 * asks this resolver what the most important next action is, instead of
 * rendering static buttons. The primary CTA row is always present —
 * Share / Block / Report are separate, low-emphasis controls and must
 * never take its place.
 */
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
      status: "Пользователь заблокирован — взаимодействие отключено",
      primary: A("unblock", "Разблокировать", "social"),
      secondary: A("report", "Пожаловаться", "ghost"),
      tertiary: [],
      coordinationOpen: false,
      meeting: null,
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

  if (!connection) {
    if (pending?.direction === "outgoing") {
      const isJoin = pending.kind === "join";
      return {
        state: isJoin ? "join_request_pending" : "outgoing_pending",
        status: isJoin ? "Запрос на присоединение отправлен" : "Привет отправлен",
        primary: A("cancel_request", "Ждём ответа", "ghost", true),
        secondary: A("cancel_request", "Отменить запрос", "ghost"),
        tertiary: [],
        coordinationOpen: false,
        meeting: null,
      };
    }
    if (pending?.direction === "incoming") {
      const isJoin = pending.kind === "join";
      return {
        state: isJoin ? "join_request_pending" : "incoming_hi",
        status: isJoin ? "Хотят присоединиться к вам" : "Вам передали привет",
        primary: A("hi_back", isJoin ? "Принять" : "Привет в ответ", "live"),
        secondary: A("view_profile", "Профиль", "social"),
        tertiary: [A("decline_request", "Отклонить", "ghost")],
        coordinationOpen: false,
        meeting: null,
      };
    }
    return {
      state: "no_relationship",
      status: "Пока не знакомы",
      primary: A("say_hi", "Say Hi", "live"),
      secondary: A("join", "Присоединиться", "social"),
      tertiary: [],
      coordinationOpen: false,
      meeting: null,
    };
  }

  const status = connection.meeting_status;
  const proposedByMe = connection.meeting_proposed_by === meId;

  if (status === "proposed" && proposedByMe) {
    return {
      state: "meeting_awaiting_peer",
      status: "Приглашение отправлено — ждём подтверждения",
      primary: A("open_meeting", "Карточка встречи", "social"),
      secondary: null,
      tertiary: [
        A("cancel_meeting", "Отозвать приглашение", "ghost"),
        A("coordinate", "Координация", "ghost"),
      ],
      coordinationOpen: true,
      meeting,
    };
  }

  if (status === "proposed") {
    return {
      state: "meeting_proposed",
      status: "Вас приглашают на встречу",
      primary: A("accept_meeting", "Принять приглашение", "live"),
      secondary: A("open_meeting", "Детали", "social"),
      tertiary: [
        A("coordinate", "Координация", "ghost"),
        A("decline_meeting", "Отклонить", "ghost"),
      ],
      coordinationOpen: true,
      meeting,
    };
  }

  if (status === "accepted") {
    return {
      state: "meeting_accepted",
      status: "Встреча подтверждена",
      primary: A("navigate", "Маршрут", "live"),
      secondary: A("open_meeting", "Карточка встречи", "social"),
      tertiary: [
        A("coordinate", "Координация", "ghost"),
        A("mark_completed", "Мы встретились", "ghost"),
      ],
      coordinationOpen: true,
      meeting,
    };
  }

  if (status === "completed") {
    return {
      state: "meeting_completed",
      status: connection.is_permanent
        ? "Постоянная связь"
        : `Встреч состоялось: ${connection.meetings_completed}`,
      primary: A("meet_again", "Встретиться снова", "live"),
      secondary: A("open_meeting", "История встреч", "social"),
      tertiary: connection.is_permanent
        ? []
        : [A("make_permanent", "Оставить в контактах", "ghost")],
      coordinationOpen: false,
      meeting,
    };
  }

  return {
    state: "mutual_connection",
    status:
      status === "declined"
        ? "Встреча отклонена — предложите другую активность"
        : "🎉 Взаимно — предложите встречу",
    primary: A("propose_meeting", "Предложить встречу", "live"),
    secondary: A("view_profile", "Профиль", "social"),
    tertiary: [],
    coordinationOpen: false,
    meeting: status === "declined" ? null : meeting,
  };
}

export function formatMeetingTime(at: string | null | undefined): string | null {
  if (!at) return null;
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
