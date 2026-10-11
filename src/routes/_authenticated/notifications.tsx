/**
 * Notification Center — the in-app source of truth.
 *
 * Every notification is a real `notifications` row written by a database
 * trigger, so this screen is complete even when the browser has never granted
 * push permission. Items are grouped by priority so a cancelled event or an
 * incoming meeting proposal can never be buried under passive discovery.
 */
import { useState } from "react";
import { announcementId } from "@/lib/community-schedule-links";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  Megaphone,
  Users,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { EmptyState, RowGroup, Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import {
  useMarkNotificationsRead,
  useNotifications,
  type AppNotification,
  type NotificationKind,
} from "@/lib/notifications";
import { getNotificationDisplay, useNotificationEntities } from "@/lib/notification-display";
import { triageNotifications } from "@/lib/notification-triage";
import { useActionableState } from "@/lib/social";
import { cn } from "@/lib/utils";
import { useI18n, translate, getLocale, systemIntlLocale } from "@/i18n";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "notifications.k1") },
      {
        name: "description",
        content: translate(getLocale(), "notifications.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "notifications.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "notifications.k3"),
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

const kindIcon: Record<NotificationKind, typeof Bell> = {
  meeting_proposed: BellRing,
  meeting_change_proposed: CalendarClock,
  meeting_accepted: CheckCheck,
  meeting_declined: Bell,
  event_time_changed: AlertTriangle,
  event_location_changed: AlertTriangle,
  event_cancelled: AlertTriangle,
  event_reminder: CalendarClock,
  community_request_approved: Users,
  community_announcement: Megaphone,
  community_event_created: CalendarClock,
  community_event_approved: CheckCheck,
  community_event_rejected: AlertTriangle,
  community_member_live: Users,
  connection_hi: BellRing,
};

function formatWhen(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return translate(getLocale(), "notifications.k4");
  if (diff < 3_600_000)
    return translate(getLocale(), "notifications.k5", { min: Math.floor(diff / 60_000) });
  if (diff < 86_400_000)
    return translate(getLocale(), "notifications.k6", { hours: Math.floor(diff / 3_600_000) });
  return new Intl.DateTimeFormat(systemIntlLocale(), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Visual urgency follows the CURRENT presentation state, never the historical
 * `priority` column: an already-accepted meeting proposal shown under Updates
 * must look like history, not like something still waiting.
 */
type RowVariant = "action" | "reminder" | "neutral";

/** One compact, fully tappable row: mark read, then deep-link. */
function NotificationRow({
  item,
  display,
  variant,
  onOpen,
}: {
  item: AppNotification;
  display: { title: string; body: string | null };
  variant: RowVariant;
  onOpen: (item: AppNotification) => void;
}) {
  const { t } = useI18n();
  const Icon = kindIcon[item.kind] ?? Bell;
  const unread = !item.read_at;

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={cn(
        "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50",
        unread && variant === "action" && "bg-live/[0.10]",
        unread && variant === "reminder" && "bg-soft-blue/[0.08]",
      )}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-2xl",
          variant === "action" && "bg-live/12 text-live",
          variant === "reminder" && "bg-soft-blue/12 text-soft-blue",
          variant === "neutral" && "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm", unread ? "font-semibold" : "font-medium")}>
          {display.title}
        </span>
        {display.body ? (
          <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
            {display.body}
          </span>
        ) : null}
        <span className="block text-[0.65rem] leading-4 text-muted-foreground">
          {formatWhen(item.created_at)}
        </span>
      </span>
      {unread ? (
        <span
          className={cn(
            "size-2 shrink-0 rounded-full",
            variant === "action" ? "bg-live" : "bg-social",
          )}
          aria-label={t("notifications.k7")}
        />
      ) : null}
    </button>
  );
}

function NotificationsPage() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { user } = useAuth();
  const notifications = useNotifications(user?.id);
  const markRead = useMarkNotificationsRead(user?.id);
  const actionable = useActionableState(user?.id);
  const [showEarlier, setShowEarlier] = useState(false);

  const items = notifications.data ?? [];
  const entities = useNotificationEntities(items);
  const unread = items.filter((n) => !n.read_at).length;

  const onOpen = (item: AppNotification) => {
    if (!item.read_at) markRead.mutate([item.id]);
    if (item.dedupe_key?.startsWith("weekly-classes:") && item.community_id) {
      void navigate({
        to: "/c/$slug",
        params: { slug: item.community_id },
        search: { view: "schedule" },
      });
      return;
    }
    const focus = announcementId(item.dedupe_key);
    if (item.kind === "community_announcement" && item.community_id && focus) {
      void navigate({
        to: "/c/$slug",
        params: { slug: item.community_id },
        search: { announcement: focus },
      });
      return;
    }
    if (item.event_id) {
      void navigate({ to: "/event/$eventId", params: { eventId: item.event_id } });
    } else if (item.connection_id) {
      void navigate({
        to: "/meeting/$connectionId",
        params: { connectionId: item.connection_id },
      });
    } else if (item.community_id) {
      void navigate({
        to: "/community/$communityId",
        params: { communityId: item.community_id },
      });
    } else if (item.kind === "connection_hi") {
      // A Hi lives in Requires Action until it is answered.
      void navigate({ to: "/meetings" });
    }
  };

  // Presentation is derived from the CURRENT action state, never from `kind`:
  // a proposal that was already accepted is history, not something to do now.
  const triaged = triageNotifications(items, actionable, entities.data);

  const groups: { key: string; title: string; variant: RowVariant; items: AppNotification[] }[] = [
    {
      key: "important",
      title: t("notifications.sectionImportant"),
      variant: "action" as RowVariant,
      items: triaged.important,
    },
    {
      key: "reminders",
      title: t("notifications.sectionReminders"),
      variant: "reminder" as RowVariant,
      items: triaged.reminders,
    },
    {
      key: "updates",
      title: t("notifications.sectionUpdates"),
      variant: "neutral" as RowVariant,
      items: triaged.updates,
    },
  ].filter((group) => group.items.length > 0);

  return (
    <AppShell
      title={t("notificationBell.k2")}
      subtitle={unread ? t("notifications.k9", { count: unread }) : undefined}
      action={
        unread ? (
          <Button
            variant="glass"
            size="icon"
            aria-label={t("notifications.k11")}
            onClick={() => markRead.mutate("all")}
          >
            <CheckCheck className="size-4 text-social" />
          </Button>
        ) : undefined
      }
    >
      {notifications.isLoading ? (
        <div className="mt-2 space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : null}

      {groups.map((group) => (
        <Section key={group.key} title={group.title}>
          <RowGroup>
            {group.items.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                display={getNotificationDisplay(item, entities.data, t, locale)}
                variant={group.variant}
                onOpen={onOpen}
              />
            ))}
          </RowGroup>
        </Section>
      ))}

      {triaged.earlier.length ? (
        <Section title={t("notifications.sectionEarlier")}>
          {showEarlier ? (
            <RowGroup>
              {triaged.earlier.map((item: AppNotification) => (
                <NotificationRow
                  key={item.id}
                  item={item}
                  display={getNotificationDisplay(item, entities.data, t, locale)}
                  variant="neutral"
                  onOpen={onOpen}
                />
              ))}
            </RowGroup>
          ) : (
            <Button variant="glass" className="w-full" onClick={() => setShowEarlier(true)}>
              {t("notifications.showEarlier", { count: triaged.earlier.length })}
            </Button>
          )}
        </Section>
      ) : null}

      {!notifications.isLoading && !items.length ? (
        <div className="mt-2">
          <EmptyState title={t("notifications.k12")} description={t("notifications.k13")} />
        </div>
      ) : null}
    </AppShell>
  );
}
