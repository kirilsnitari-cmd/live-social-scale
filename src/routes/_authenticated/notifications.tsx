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

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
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

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [
      { title: "Уведомления — Live Social" },
      {
        name: "description",
        content:
          "Центр уведомлений Live Social: приглашения на встречи, изменения событий, напоминания и анонсы сообществ.",
      },
      { property: "og:title", content: "Уведомления — Live Social" },
      {
        property: "og:description",
        content: "Всё важное о ваших встречах и событиях в одном месте.",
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
  if (diff < 60_000) return "только что";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} мин назад`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} ч назад`;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function NotificationRow({
  item,
  onDelete,
}: {
  item: AppNotification;
  onDelete: (id: string) => void;
}) {
  const Icon = kindIcon[item.kind] ?? Bell;
  const critical = item.priority === "critical";

  const body = (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-2xl",
          critical ? "bg-live/15 text-live" : "bg-social/15 text-social",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{item.title}</p>
        {item.body ? <p className="mt-0.5 text-xs text-muted-foreground">{item.body}</p> : null}
        <p className="mt-1 text-[0.65rem] text-muted-foreground">{formatWhen(item.created_at)}</p>
      </div>
      {!item.read_at ? (
        <span className="bg-live mt-1.5 size-2 shrink-0 rounded-full" aria-label="Новое" />
      ) : null}
    </div>
  );

  return (
    <GlassCard className={cn("space-y-2", critical && !item.read_at && "border-live/30")}>
      {item.event_id ? (
        <Link to="/event/$eventId" params={{ eventId: item.event_id }} className="block">
          {body}
        </Link>
      ) : item.connection_id ? (
        <Link
          to="/meeting/$connectionId"
          params={{ connectionId: item.connection_id }}
          className="block"
        >
          {body}
        </Link>
      ) : item.community_id ? (
        <Link
          to="/community/$communityId"
          params={{ communityId: item.community_id }}
          className="block"
        >
          {body}
        </Link>
      ) : (
        body
      )}
      <button
        type="button"
        onClick={() => onDelete(item.id)}
        className="inline-flex items-center gap-1 text-[0.65rem] text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="size-3" aria-hidden /> Убрать
      </button>
    </GlassCard>
  );
}

function NotificationsPage() {
  const { user } = useAuth();
  const notifications = useNotifications(user?.id);
  const markRead = useMarkNotificationsRead(user?.id);
  const remove = useDeleteNotification(user?.id);

  const items = notifications.data ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  const byPriority = (priority: NotificationPriority) =>
    items.filter((item) => item.priority === priority);

  const groups: { priority: NotificationPriority; items: AppNotification[] }[] = (
    ["critical", "reminder", "discovery"] as NotificationPriority[]
  )
    .map((priority) => ({ priority, items: byPriority(priority) }))
    .filter((group) => group.items.length > 0);

  const onDelete = (id: string) =>
    remove.mutate(id, { onError: (error: Error) => toast.error(error.message) });

  return (
    <AppShell
      title="Уведомления"
      subtitle={unread ? `${unread} новых` : "Всё прочитано"}
      action={
        unread ? (
          <Button
            variant="glass"
            size="icon"
            aria-label="Отметить всё прочитанным"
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
            <Skeleton key={index} className="h-20 w-full rounded-3xl" />
          ))}
        </div>
      ) : null}

      {groups.map((group) => (
        <Section key={group.priority} title={priorityLabel[group.priority]}>
          <div className="space-y-2">
            {group.items.map((item) => (
              <NotificationRow key={item.id} item={item} onDelete={onDelete} />
            ))}
          </div>
        </Section>
      ))}

      {!notifications.isLoading && !items.length ? (
        <div className="mt-2">
          <EmptyState
            title="Пока тихо"
            description="Здесь появятся приглашения на встречи, изменения событий, напоминания и анонсы ваших сообществ."
          />
        </div>
      ) : null}
    </AppShell>
  );
}
