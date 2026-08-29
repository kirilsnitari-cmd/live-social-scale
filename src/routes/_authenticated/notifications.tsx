/**
 * Notification Center — the in-app source of truth.
 *
 * Every notification is a real `notifications` row written by a database
 * trigger, so this screen is complete even when the browser has never granted
 * push permission. Items are grouped by priority so a cancelled event or an
 * incoming meeting proposal can never be buried under passive discovery.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  Megaphone,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { EmptyState, RowGroup, Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import {
  priorityLabel,
  useDeleteNotification,
  useMarkNotificationsRead,
  useNotifications,
  type AppNotification,
  type NotificationKind,
  type NotificationPriority,
} from "@/lib/notifications";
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
  meeting_accepted: CheckCheck,
  meeting_declined: Bell,
  event_time_changed: AlertTriangle,
  event_location_changed: AlertTriangle,
  event_cancelled: AlertTriangle,
  event_reminder: CalendarClock,
  community_request_approved: Users,
  community_announcement: Megaphone,
  community_event_created: CalendarClock,
  community_member_live: Users,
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

/** One compact, fully tappable row: mark read, then deep-link. */
function NotificationRow({
  item,
  display,
  onOpen,
}: {
  item: AppNotification;
  display: { title: string; body: string | null };
  onOpen: (item: AppNotification) => void;
}) {
  const { t } = useI18n();
  const Icon = kindIcon[item.kind] ?? Bell;
  const critical = item.priority === "critical";
  const unread = !item.read_at;

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={cn(
        "flex w-full items-center gap-3 px-4 py-3 text-left",
        unread && "bg-social/[0.03]",
        critical && unread && "bg-live/[0.04]",
      )}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-2xl",
          critical ? "bg-live/12 text-live" : "bg-muted text-muted-foreground",
          unread && !critical && "bg-social/12 text-social",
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
        <span className="mt-0.5 block text-[0.65rem] text-muted-foreground">
          {formatWhen(item.created_at)}
        </span>
      </span>
      {unread ? (
        <span
          className="bg-live size-2 shrink-0 rounded-full"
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

  const items = notifications.data ?? [];
  const entities = useNotificationEntities(items);
  const unread = items.filter((n) => !n.read_at).length;

  const onOpen = (item: AppNotification) => {
    if (!item.read_at) markRead.mutate([item.id]);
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
    }
  };

  const byPriority = (priority: NotificationPriority) =>
    items.filter((item) => item.priority === priority);

  const groups: { priority: NotificationPriority; items: AppNotification[] }[] = (
    ["critical", "reminder", "discovery"] as NotificationPriority[]
  )
    .map((priority) => ({ priority, items: byPriority(priority) }))
    .filter((group) => group.items.length > 0);

  const onDelete = (id: string) =>
    remove.mutate(id, { onError: (error: Error) => toast.error(userMessage(error)) });

  return (
    <AppShell
      title={t("notificationBell.k2")}
      subtitle={unread ? t("notifications.k9", { count: unread }) : t("notifications.k10")}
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
        <Section key={group.priority} title={priorityLabel[group.priority]}>
          <RowGroup>
            {group.items.map((item) => (
              <NotificationRow key={item.id} item={item} onDelete={onDelete} />
            ))}
          </RowGroup>
        </Section>
      ))}

      {!notifications.isLoading && !items.length ? (
        <div className="mt-2">
          <EmptyState title={t("notifications.k12")} description={t("notifications.k13")} />
        </div>
      ) : null}
    </AppShell>
  );
}
