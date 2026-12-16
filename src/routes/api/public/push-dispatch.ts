/**
 * Web Push dispatcher — the single server-side delivery path.
 *
 * Durable `notifications` rows stay the source of truth. A database trigger
 * queues one `push_outbox` row per push-eligible notification and wakes this
 * endpoint through pg_net, so delivery never depends on the sender keeping a
 * browser open, and never depends on which client created the notification.
 *
 * Dedupe: the outbox row is unique per notification and is CLAIMED (stamped
 * `processed_at`) before any push is sent, so realtime invalidation, repeated
 * wake-ups or overlapping runs can never re-send the same notification.
 *
 * Privacy: payload copy is built here from a small localized catalogue plus a
 * display name / event name. Coordinates, member lists, internal ids and raw
 * database errors are never part of a lock-screen visible payload.
 */
import { createFileRoute } from "@tanstack/react-router";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { announcementId } from "@/lib/community-schedule-links";

type Locale = "ru" | "en";

/** Loose builder shape: this route deliberately touches service-only tables. */
type QueryBuilder = {
  [method: string]: (...args: unknown[]) => QueryBuilder & PromiseLike<{ data: unknown }>;
};

type OutboxRow = { id: number; notification_id: string };

type NotificationRow = {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string | null;
  actor_id: string | null;
  event_id: string | null;
  community_id: string | null;
  connection_id: string | null;
  dedupe_key: string | null;
};

type SubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: string;
};

const copy: Record<Locale, Record<string, { title: string; body: (n: Names) => string }>> = {
  en: {
    sports_ping_received: { title: "LiveSocial", body: (n) => `${n.actor ?? "Someone"} sent you a sports request` },
    sports_ping_response: { title: "LiveSocial", body: (n) => `${n.actor ?? "Someone"} accepted your sports request` },
    connection_hi: { title: "LiveSocial", body: (n) => `${n.actor ?? "Someone"} says Hi 👋` },
    meeting_proposed: { title: "LiveSocial", body: (n) => `${n.actor ?? "Someone"} wants to meet` },
    meeting_change_proposed: {
      title: "LiveSocial",
      body: (n) => `${n.actor ?? "Someone"} suggested a change to your meeting`,
    },
    meeting_accepted: {
      title: "LiveSocial",
      body: (n) => `${n.actor ?? "Someone"} confirmed your meeting`,
    },
    meeting_declined: { title: "LiveSocial", body: () => "A meeting invitation was declined" },
    event_time_changed: {
      title: "LiveSocial",
      body: (n) => `Time changed: ${n.event ?? "an event"}`,
    },
    event_location_changed: {
      title: "LiveSocial",
      body: (n) => `Place changed: ${n.event ?? "an event"}`,
    },
    event_cancelled: { title: "LiveSocial", body: (n) => `Cancelled: ${n.event ?? "an event"}` },
    event_reminder: { title: "LiveSocial", body: (n) => `Coming up: ${n.event ?? "your event"}` },
    community_announcement: {
      title: "LiveSocial",
      body: (n) => `New announcement in ${n.community ?? "your community"}`,
    },
  },
  ru: {
    connection_hi: {
      title: "LiveSocial",
      body: (n) => `${n.actor ?? "Кто-то"} говорит «Привет» 👋`,
    },
    meeting_proposed: {
      title: "LiveSocial",
      body: (n) => `${n.actor ?? "Кто-то"} хочет встретиться`,
    },
    meeting_change_proposed: {
      title: "LiveSocial",
      body: (n) => `${n.actor ?? "Кто-то"} предложил изменить встречу`,
    },
    meeting_accepted: {
      title: "LiveSocial",
      body: (n) => `${n.actor ?? "Кто-то"} подтвердил встречу`,
    },
    meeting_declined: { title: "LiveSocial", body: () => "Приглашение на встречу отклонено" },
    event_time_changed: {
      title: "LiveSocial",
      body: (n) => `Время изменилось: ${n.event ?? "событие"}`,
    },
    event_location_changed: {
      title: "LiveSocial",
      body: (n) => `Место изменилось: ${n.event ?? "событие"}`,
    },
    event_cancelled: { title: "LiveSocial", body: (n) => `Отменено: ${n.event ?? "событие"}` },
    event_reminder: { title: "LiveSocial", body: (n) => `Скоро: ${n.event ?? "ваше событие"}` },
    community_announcement: {
      title: "LiveSocial",
      body: (n) => `Новое объявление в ${n.community ?? "вашем сообществе"}`,
    },
  },
};

type Names = { actor?: string; event?: string; community?: string };

function deepLink(row: NotificationRow, slug: string | undefined): string {
  if (row.kind === "sports_ping_received" || row.kind === "sports_ping_response") return "/profile";
  if (row.dedupe_key?.startsWith("weekly-classes:") && row.community_id)
    return `/c/${encodeURIComponent(slug ?? row.community_id)}?view=schedule`;
  const focus = announcementId(row.dedupe_key);
  if (row.kind === "community_announcement" && row.community_id && focus)
    return `/c/${encodeURIComponent(slug ?? row.community_id)}?announcement=${focus}`;
  if (row.kind === "connection_hi") return "/meetings";
  if (row.connection_id) return `/meeting/${row.connection_id}`;
  if (row.event_id) return `/event/${row.event_id}`;
  if (slug) return `/c/${slug}`;
  return "/notifications";
}

export const Route = createFileRoute("/api/public/push-dispatch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["PUSH_DISPATCH_SECRET"];
        const provided = request.headers.get("x-push-secret");
        if (!secret || !provided || provided !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }

        const vapid = {
          subject: process.env["VAPID_SUBJECT"] ?? "mailto:hello@livesocial.app",
          publicKey: process.env["VAPID_PUBLIC_KEY"],
          privateKey: process.env["VAPID_PRIVATE_KEY"],
        };
        if (!vapid.publicKey || !vapid.privateKey) {
          return new Response(JSON.stringify({ skipped: "vapid-not-configured" }), { status: 200 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Loosely typed on purpose: this route touches service-only tables.
        const admin = supabaseAdmin as unknown as { from: (table: string) => QueryBuilder };

        // Claim under a lease BEFORE sending: one notification can never push
        // twice, and a crash after claiming only parks the row for 2 minutes.
        const rpc = supabaseAdmin as unknown as {
          rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown }>;
        };
        const claimed = await rpc.rpc("push_outbox_claim", { _limit: 50 });
        const claimedRows = (claimed.data ?? []) as OutboxRow[];
        if (!claimedRows.length) return Response.json({ sent: 0, claimed: 0 });
        const outboxByNotification = new Map(claimedRows.map((r) => [r.notification_id, r.id]));
        const delivered: number[] = [];
        const retry: number[] = [];
        let lastError: string | null = null;

        const notifications = await admin
          .from("notifications")
          .select(
            "id, user_id, kind, title, body, actor_id, event_id, community_id, connection_id, dedupe_key",
          )
          .in(
            "id",
            claimedRows.map((r) => r.notification_id),
          );
        const items = (notifications.data ?? []) as NotificationRow[];
        const foundIds = new Set(items.map((i) => i.id));
        // Notification deleted meanwhile: nothing to deliver, never retry.
        for (const row of claimedRows) {
          if (!foundIds.has(row.notification_id)) delivered.push(row.id);
        }
        if (!items.length) {
          await rpc.rpc("push_outbox_complete", { _delivered: delivered, _retry: [], _failed: [] });
          return Response.json({ sent: 0, claimed: claimedRows.length });
        }

        const uniq = (values: (string | null)[]) =>
          Array.from(new Set(values.filter((v): v is string => Boolean(v))));

        const actorIds = uniq(items.map((i) => i.actor_id));
        const eventIds = uniq(items.map((i) => i.event_id));
        const communityIds = uniq(items.map((i) => i.community_id));
        const userIds = uniq(items.map((i) => i.user_id));

        const [actors, events, communities, subscriptions] = await Promise.all([
          actorIds.length
            ? admin.from("profiles").select("id, display_name").in("id", actorIds)
            : Promise.resolve({ data: [] }),
          eventIds.length
            ? admin.from("events").select("id, name").in("id", eventIds)
            : Promise.resolve({ data: [] }),
          communityIds.length
            ? admin.from("communities").select("id, name, slug").in("id", communityIds)
            : Promise.resolve({ data: [] }),
          admin
            .from("push_subscriptions")
            .select("id, user_id, endpoint, p256dh, auth, locale")
            .in("user_id", userIds)
            .eq("enabled", true),
        ]);

        const actorName = new Map<string, string>();
        for (const row of (actors.data ?? []) as { id: string; display_name: string | null }[]) {
          if (row.display_name) actorName.set(row.id, row.display_name);
        }
        const eventName = new Map<string, string>();
        for (const row of (events.data ?? []) as { id: string; name: string }[]) {
          eventName.set(row.id, row.name);
        }
        const communityInfo = new Map<string, { name: string; slug: string | null }>();
        for (const row of (communities.data ?? []) as {
          id: string;
          name: string;
          slug: string | null;
        }[]) {
          communityInfo.set(row.id, { name: row.name, slug: row.slug });
        }

        const byUser = new Map<string, SubscriptionRow[]>();
        for (const row of (subscriptions.data ?? []) as SubscriptionRow[]) {
          const list = byUser.get(row.user_id) ?? [];
          list.push(row);
          byUser.set(row.user_id, list);
        }

        let sent = 0;
        const dead: string[] = [];

        for (const item of items) {
          const outboxId = outboxByNotification.get(item.id);
          const targets = byUser.get(item.user_id) ?? [];
          // No device subscribed: the durable notification already covers it.
          if (!targets.length) {
            if (outboxId !== undefined) delivered.push(outboxId);
            continue;
          }
          const community = item.community_id ? communityInfo.get(item.community_id) : undefined;
          const names: Names = {
            actor: item.actor_id ? actorName.get(item.actor_id) : undefined,
            event: item.event_id ? eventName.get(item.event_id) : undefined,
            community: community?.name,
          };
          const url = deepLink(item, community?.slug ?? undefined);

          let itemSent = 0;
          let transient = 0;

          // One device failure must never block the user's other devices.
          await Promise.allSettled(
            targets.map(async (target) => {
              const locale: Locale = target.locale === "en" ? "en" : "ru";
              const entry = copy[locale][item.kind] ?? copy[locale]["connection_hi"]!;
              const payload = {
                title: entry.title,
                body: entry.body(names),
                url,
                tag: item.id,
              };
              try {
                const push = await buildPushPayload(
                  { data: payload, options: { ttl: 60 * 60 * 12, urgency: "high" } },
                  {
                    endpoint: target.endpoint,
                    expirationTime: null,
                    keys: { p256dh: target.p256dh, auth: target.auth },
                  },
                  vapid,
                );
                const response = await fetch(target.endpoint, {
                  method: push.method,
                  headers: push.headers,
                  body: push.body as unknown as BodyInit,
                });
                // 404/410 = the browser dropped this subscription for good.
                if (response.status === 404 || response.status === 410) {
                  dead.push(target.id);
                  return;
                }
                if (response.ok) {
                  sent += 1;
                  itemSent += 1;
                  return;
                }
                // 429 and 5xx are provider hiccups: retry with backoff.
                if (response.status === 429 || response.status >= 500) transient += 1;
                lastError = `push ${response.status}`;
                console.error(
                  `push send failed [${response.status}]: ${await response.text().catch(() => "")}`,
                );
              } catch (error) {
                transient += 1;
                lastError = "push network error";
                console.error("push send error", error);
              }
            }),
          );

          if (outboxId === undefined) continue;
          if (itemSent > 0 || transient === 0) delivered.push(outboxId);
          else retry.push(outboxId);
        }

        if (dead.length) {
          await admin.from("push_subscriptions").delete().in("id", dead);
        }

        await rpc.rpc("push_outbox_complete", {
          _delivered: delivered,
          _retry: retry,
          _failed: [],
          _error: lastError,
        });

        return Response.json({
          claimed: claimedRows.length,
          sent,
          delivered: delivered.length,
          retry: retry.length,
          removed: dead.length,
        });
      },
    },
  },
});
