/**
 * Presentation layer for system-owned notification copy.
 *
 * Notification rows are written by database triggers with Russian system
 * strings baked in. Instead of rewriting the schema or migrating history, the
 * UI treats `kind` as the source of truth and renders localized copy from i18n,
 * enriching it with entities resolved in ONE batched query per type (never
 * N+1). Only columns the current user is already allowed to read are used, and
 * user-generated text (announcement bodies) is never translated.
 *
 * When an entity can't be resolved (deleted row, lost access, old data) the
 * stored `title`/`body` is used verbatim, so old notifications stay usable.
 */
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { intlLocale, type Locale, type TranslateFn } from "@/i18n";
import type { AppNotification } from "@/lib/notifications";

export type NotificationEntities = {
  actors: Record<string, string>;
  events: Record<string, { name: string; place: string | null; starts_at: string }>;
  communities: Record<string, string>;
};

const emptyEntities: NotificationEntities = { actors: {}, events: {}, communities: {} };

const uniq = (values: (string | null)[]) =>
  Array.from(new Set(values.filter((value): value is string => Boolean(value)))).sort();

/** One batched read per entity type for the whole visible list. */
export function useNotificationEntities(items: AppNotification[]) {
  const actorIds = uniq(items.map((item) => item.actor_id));
  const eventIds = uniq(items.map((item) => item.event_id));
  const communityIds = uniq(items.map((item) => item.community_id));

  return useQuery({
    queryKey: ["notification-entities", actorIds, eventIds, communityIds],
    enabled: Boolean(actorIds.length || eventIds.length || communityIds.length),
    staleTime: 60_000,
    queryFn: async (): Promise<NotificationEntities> => {
      const [profiles, events, communities] = await Promise.all([
        actorIds.length
          ? supabase.from("profiles").select("id, display_name").in("id", actorIds)
          : Promise.resolve({ data: [], error: null }),
        eventIds.length
          ? supabase.from("events").select("id, name, place, starts_at").in("id", eventIds)
          : Promise.resolve({ data: [], error: null }),
        communityIds.length
          ? supabase.from("communities").select("id, name").in("id", communityIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const result: NotificationEntities = { actors: {}, events: {}, communities: {} };
      for (const row of profiles.data ?? []) {
        if (row.display_name) result.actors[row.id] = row.display_name;
      }
      for (const row of events.data ?? []) {
        result.events[row.id] = {
          name: row.name,
          place: row.place ?? null,
          starts_at: row.starts_at,
        };
      }
      for (const row of communities.data ?? []) {
        result.communities[row.id] = row.name;
      }
      return result;
    },
  });
}

function formatWhen(iso: string, locale: Locale) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** `event-reminder:<id>:<slot>` → the localized reminder title. */
function reminderTitle(dedupe: string | null, t: TranslateFn) {
  const slot = dedupe?.split(":").pop();
  if (slot === "day") return t("notify.event_reminder.day");
  if (slot === "hour") return t("notify.event_reminder.hour");
  if (slot === "start") return t("notify.event_reminder.start");
  return t("notify.event_reminder.default");
}

/**
 * Localized system copy for one notification. Falls back to the stored strings
 * whenever the referenced entity is unavailable.
 */
export function getNotificationDisplay(
  item: AppNotification,
  entities: NotificationEntities | undefined,
  t: TranslateFn,
  locale: Locale,
): { title: string; body: string | null } {
  const data = entities ?? emptyEntities;
  const stored = { title: item.title, body: item.body };
  const actor = item.actor_id ? data.actors[item.actor_id] : undefined;
  const event = item.event_id ? data.events[item.event_id] : undefined;
  const community = item.community_id ? data.communities[item.community_id] : undefined;

  switch (item.kind) {
    case "sports_ping_received":
      return { title: t("notify.sports_ping_received.title"), body: t("notify.sports_ping_received.body", { actor: actor ?? t("notify.sports_ping_received.someone") }) };
    case "sports_ping_response":
      return { title: t("notify.sports_ping_response.title"), body: t("notify.sports_ping_response.body", { actor: actor ?? t("notify.sports_ping_response.someone") }) };
    case "connection_hi":
      if (!actor) return stored;
      return {
        title: t("notify.connection_hi.title"),
        body: t("notify.connection_hi.body", { actor }),
      };
    case "meeting_proposed":
      if (!actor) return stored;
      return {
        title: t("notify.meeting_proposed.title"),
        body: t("notify.meeting_proposed.body", { actor }),
      };
    case "meeting_change_proposed":
      if (!actor) return stored;
      return {
        title: t("notify.meeting_change_proposed.title"),
        body: t("notify.meeting_change_proposed.body", { actor }),
      };
    case "meeting_accepted":
      if (!actor) return stored;
      return {
        title: t("notify.meeting_accepted.title"),
        body: t("notify.meeting_accepted.body", { actor }),
      };
    case "meeting_declined":
      return { title: t("notify.meeting_declined.title"), body: t("notify.meeting_declined.body") };
    case "event_cancelled":
      if (!event) return stored;
      return {
        title: t("notify.event_cancelled.title"),
        body: t("notify.event_cancelled.body", { event: event.name }),
      };
    case "event_time_changed":
      if (!event) return stored;
      return {
        title: t("notify.event_time_changed.title"),
        body: t("notify.event_time_changed.body", {
          event: event.name,
          when: formatWhen(event.starts_at, locale),
        }),
      };
    case "event_location_changed":
      if (!event) return stored;
      return {
        title: t("notify.event_location_changed.title"),
        body: t("notify.event_location_changed.body", {
          event: event.name,
          place: event.place ?? t("notify.newPlace"),
        }),
      };
    case "event_reminder":
      if (!event) return stored;
      return {
        title: reminderTitle(item.dedupe_key ?? null, t),
        body: [event.name, event.place].filter(Boolean).join(" · "),
      };
    case "community_request_approved":
      if (!community) return stored;
      return {
        title: t("notify.community_request_approved.title"),
        body: t("notify.community_request_approved.body", { community }),
      };
    case "community_event_created":
      if (item.dedupe_key?.startsWith("weekly-classes:") && community)
        return { title: t("weekly.updated", { community }), body: item.body };
      if (!community || !event) return stored;
      return {
        title: t("notify.community_event_created.title", { community }),
        body: event.name,
      };
    case "community_event_approved":
      if (!community || !event) return stored;
      return {
        title: t("notify.community_event_approved.title", { community }),
        body: t("notify.community_event_approved.body", { event: event.name }),
      };
    case "community_event_rejected":
      if (!community || !event) return stored;
      return {
        title: t("notify.community_event_rejected.title", { community }),
        // Any moderator reason is stored verbatim on the row.
        body: item.body || t("notify.community_event_rejected.body", { event: event.name }),
      };
    case "community_announcement": {
      // The body is host-written content and is never translated. The stored
      // title carries a known `<community>: ` prefix we can safely strip.
      if (!community) return stored;
      const prefix = `${community}: `;
      const headline = item.title.startsWith(prefix) ? item.title.slice(prefix.length) : item.title;
      return {
        title: t("notify.community_announcement.title", { community }),
        body: [headline, item.body].filter(Boolean).join(" — ") || null,
      };
    }
    default:
      return stored;
  }
}
