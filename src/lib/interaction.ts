/**
 * Single source of truth for the relationship state machine.
 *
 * Every surface that shows another user (map sheet, inbox, chat header)
 * asks this resolver what the most important next action is, instead of
 * rendering static buttons.
 */
import type { Connection, ConnectionRequest } from "@/lib/social";

export type InteractionState =
  | "none"
  | "request_sent"
  | "request_received"
  | "mutual"
  | "meeting_awaiting_peer"
  | "meeting_proposed"
  | "meeting_accepted"
  | "meeting_completed";

export type ActionId =
  | "say_hi"
  | "join"
  | "cancel_request"
  | "hi_back"
  | "decline_request"
  | "propose_meeting"
  | "message"
  | "cancel_meeting"
  | "accept_meeting"
  | "decline_meeting"
  | "navigate"
  | "meet_again"
  | "make_permanent"
  | "mark_completed";

export type ActionDescriptor = {
  id: ActionId;
  label: string;
  tone: "live" | "social" | "ghost";
};

export type InteractionResolution = {
  state: InteractionState;
  /** Short human explanation of where the relationship stands. */
  status: string;
  primary: ActionDescriptor | null;
  /** Rendered next to the primary action. */
  secondary: ActionDescriptor[];
  /** Low-emphasis actions (cancel / decline). */
  tertiary: ActionDescriptor[];
  /** Meeting details worth surfacing, when there are any. */
  meeting: {
    label: string | null;
    at: string | null;
    lat: number | null;
    lng: number | null;
  } | null;
};

const A = (id: ActionId, label: string, tone: ActionDescriptor["tone"]): ActionDescriptor => ({
  id,
  label,
  tone,
});

export function resolveInteraction(input: {
  meId: string | null | undefined;
  connection: Connection | null;
  pending: ConnectionRequest | null;
}): InteractionResolution {
  const { meId, connection, pending } = input;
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
      return {
        state: "request_sent",
        status: pending.kind === "hi" ? "Привет отправлен" : "Запрос отправлен",
        primary: A("cancel_request", "Ждём ответа", "ghost"),
        secondary: [],
        tertiary: [A("cancel_request", "Отменить запрос", "ghost")],
        meeting: null,
      };
    }
    if (pending?.direction === "incoming") {
      return {
        state: "request_received",
        status: pending.kind === "hi" ? "Вам передали привет" : "Хотят присоединиться",
        primary: A("hi_back", "Привет в ответ", "live"),
        secondary: [],
        tertiary: [A("decline_request", "Отклонить", "ghost")],
        meeting: null,
      };
    }
    return {
      state: "none",
      status: "Пока не знакомы",
      primary: A("say_hi", "Say Hi", "live"),
      secondary: [A("join", "Присоединиться", "social")],
      tertiary: [],
      meeting: null,
    };
  }

  const status = connection.meeting_status;
  const proposedByMe = connection.meeting_proposed_by === meId;

  if (status === "proposed" && proposedByMe) {
    return {
      state: "meeting_awaiting_peer",
      status: "Встреча предложена — ждём подтверждения",
      primary: A("message", "Обсудить в чате", "social"),
      secondary: [],
      tertiary: [A("cancel_meeting", "Отозвать предложение", "ghost")],
      meeting,
    };
  }

  if (status === "proposed") {
    return {
      state: "meeting_proposed",
      status: "Вам предложили встречу",
      primary: A("accept_meeting", "Принять встречу", "live"),
      secondary: [A("message", "Обсудить", "social")],
      tertiary: [A("decline_meeting", "Отклонить", "ghost")],
      meeting,
    };
  }

  if (status === "accepted") {
    return {
      state: "meeting_accepted",
      status: "Встреча подтверждена",
      primary: A("navigate", "Маршрут", "live"),
      secondary: [A("message", "Сообщение", "social")],
      tertiary: [A("mark_completed", "Мы встретились", "ghost")],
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
      secondary: connection.is_permanent
        ? [A("message", "Сообщение", "social")]
        : [A("make_permanent", "Оставить в контактах", "social")],
      tertiary: connection.is_permanent ? [] : [A("message", "Сообщение", "ghost")],
      meeting,
    };
  }

  return {
    state: "mutual",
    status: status === "declined" ? "Встреча отклонена — можно предложить другую" : "Взаимный привет",
    primary: A("propose_meeting", "Предложить встречу", "live"),
    secondary: [A("message", "Сообщение", "social")],
    tertiary: [],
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
