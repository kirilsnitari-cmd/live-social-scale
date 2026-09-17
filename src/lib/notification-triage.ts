/**
 * State-aware presentation of the durable notification history.
 *
 * The `notifications` table stays append-only and remains the source of truth:
 * nothing here deletes or rewrites a row. What changes is the *presentation*.
 * A notification row records that something happened once; whether it still
 * needs the user is a property of the CURRENT entity state, so:
 *
 *  - IMPORTANT  = rows whose underlying action is still unresolved right now
 *                 (pending incoming Hi, meeting proposal / change awaiting the
 *                 current user). Resolved outcomes drop to Updates.
 *  - REMINDERS  = at most ONE reminder per event — the latest lifecycle stage —
 *                 and only while the event has not ended.
 *  - UPDATES    = recent informational activity.
 *  - EARLIER    = everything else, collapsed, so history stays reachable.
 */
import { EVENT_FALLBACK_DURATION_MS } from "@/lib/agenda";
import type { AppNotification } from "@/lib/notifications";
import type { NotificationEntities } from "@/lib/notification-display";

/** Current, live action state read from the existing inbox query. */
export type ActionableState = {
  /** Connection ids with a meeting proposal awaiting the current user. */
  meetingConnectionIds: Set<string>;
  /** Connection ids with a change proposal awaiting the current user. */
  changeConnectionIds: Set<string>;
  /** Ids of still-pending incoming Hi requests. */
  pendingHiRequestIds: Set<string>;
};

export const emptyActionableState: ActionableState = {
  meetingConnectionIds: new Set(),
  changeConnectionIds: new Set(),
  pendingHiRequestIds: new Set(),
};

/** `connection-hi:<request id>` → request id. */
export function hiRequestId(item: AppNotification): string | null {
  const key = item.dedupe_key;
  if (!key?.startsWith("connection-hi:")) return null;
  return key.slice("connection-hi:".length) || null;
}

/** `event-reminder:<event id>:<slot>` → slot. */
export function reminderSlot(item: AppNotification): string | null {
  if (!item.dedupe_key?.startsWith("event-reminder:")) return null;
  return item.dedupe_key.split(":").pop() ?? null;
}

const SLOT_RANK: Record<string, number> = { day: 1, hour: 2, start: 3 };

/** Latest lifecycle stage wins; unknown slots fall back to recency. */
function reminderRank(item: AppNotification) {
  const slot = reminderSlot(item);
  return slot ? (SLOT_RANK[slot] ?? 0) : 0;
}

/**
 * Is the row STILL an action? Derived from entity state, never from `kind`.
 * Rows we cannot resolve (missing connection, old data) are treated as history,
 * which is the safe direction: history never looks urgent.
 */
export function isStillActionable(item: AppNotification, state: ActionableState): boolean {
  switch (item.kind) {
    case "meeting_proposed":
      return Boolean(item.connection_id && state.meetingConnectionIds.has(item.connection_id));
    case "meeting_change_proposed":
      return Boolean(item.connection_id && state.changeConnectionIds.has(item.connection_id));
    case "connection_hi": {
      const requestId = hiRequestId(item);
      return Boolean(requestId && state.pendingHiRequestIds.has(requestId));
    }
    default:
      return false;
  }
}

/** An event reminder is only current while the event has not ended. */
function reminderIsCurrent(
  item: AppNotification,
  entities: NotificationEntities | undefined,
  now: number,
) {
  const event = item.event_id ? entities?.events[item.event_id] : undefined;
  if (!event) return false;
  const starts = new Date(event.starts_at).getTime();
  if (!Number.isFinite(starts)) return false;
  return starts + EVENT_FALLBACK_DURATION_MS > now;
}

/** Anything newer than this stays in Updates; older history collapses. */
export const RECENT_UPDATE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export type TriagedNotifications = {
  important: AppNotification[];
  reminders: AppNotification[];
  updates: AppNotification[];
  earlier: AppNotification[];
};

/**
 * Reminder rows that are SUPERSEDED by a newer stage of the same event's
 * reminder lifecycle ("tomorrow" → "in an hour" → "starting").
 *
 * One lifecycle is ONE user-facing reminder, so only the newest stage per event
 * is ever presented — and, because the bell uses this exact same set, only that
 * stage can contribute to the unread count. Durable rows are never touched.
 */
export function supersededReminderIds(items: AppNotification[]): Set<string> {
  const best = new Map<string, AppNotification>();
  for (const item of items) {
    if (item.kind !== "event_reminder" || !item.event_id) continue;
    const current = best.get(item.event_id);
    if (
      !current ||
      reminderRank(item) > reminderRank(current) ||
      (reminderRank(item) === reminderRank(current) && item.created_at > current.created_at)
    ) {
      best.set(item.event_id, item);
    }
  }
  const keep = new Set([...best.values()].map((item) => item.id));
  const superseded = new Set<string>();
  for (const item of items) {
    if (item.kind !== "event_reminder" || !item.event_id) continue;
    if (!keep.has(item.id)) superseded.add(item.id);
  }
  return superseded;
}

/**
 * Reminder lifecycle rows that must NOT be presented anywhere in the
 * Notification Center: superseded stages AND stages whose event has already
 * ended (or whose event can no longer be resolved). Expired reminders never
 * fall back into Updates or Earlier — the whole lifecycle disappears once the
 * event is over. The bell unread count uses this same set so the badge matches
 * exactly what the user can see.
 *
 * Durable `notifications` rows are never touched — this is presentation-only.
 */
export function hiddenReminderIds(
  items: AppNotification[],
  entities: NotificationEntities | undefined,
  now = Date.now(),
): Set<string> {
  const hidden = new Set<string>();
  for (const id of supersededReminderIds(items)) hidden.add(id);
  for (const item of items) {
    if (item.kind !== "event_reminder") continue;
    if (hidden.has(item.id)) continue;
    if (!reminderIsCurrent(item, entities, now)) hidden.add(item.id);
  }
  return hidden;
}

/**
 * Split the visible history into the four presentation buckets.
 * `items` is expected newest-first (the query already orders that way).
 */
export function triageNotifications(
  items: AppNotification[],
  state: ActionableState,
  entities: NotificationEntities | undefined,
  now = Date.now(),
): TriagedNotifications {
  const important: AppNotification[] = [];
  const reminders: AppNotification[] = [];
  const updates: AppNotification[] = [];
  const earlier: AppNotification[] = [];

  // Reminder lifecycle rows that are superseded or whose event has ended are
  // hidden everywhere — they must never fall back into Updates or Earlier.
  const hidden = hiddenReminderIds(items, entities, now);

  for (const item of items) {
    if (item.kind === "event_reminder" && hidden.has(item.id)) continue;
    if (isStillActionable(item, state)) {
      important.push(item);
      continue;
    }
    if (item.kind === "event_reminder") {
      reminders.push(item);
      continue;
    }
    const fresh = now - new Date(item.created_at).getTime() < RECENT_UPDATE_WINDOW_MS;
    (fresh ? updates : earlier).push(item);
  }

  return { important, reminders, updates, earlier };
}
