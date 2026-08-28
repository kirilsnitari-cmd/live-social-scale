/**
 * The one notification bell.
 *
 * Every primary surface (Map, Overview, Meetings, Profile, Community) renders
 * this exact component, so there is a single Notification Center destination
 * and a single unread state: `useUnreadCount` reads one React Query cache key,
 * `useRealtimeNotifications` keeps it live, and marking notifications read in
 * one place updates the indicator everywhere at once.
 *
 * Never build a per-screen bell, counter or inbox on top of this.
 */
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";
import { useRealtimeNotifications, useUnreadCount } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";

type NotificationBellProps = {
  /**
   * `count` shows a compact number (roomy headers).
   * `dot` shows a single subtle dot — used where space is tight, like the map
   * header next to LIVE and Search.
   */
  indicator?: "count" | "dot";
  className?: string;
};

export function NotificationBell({ indicator = "count", className }: NotificationBellProps) {
  const { t } = useI18n();
  const { user } = useAuth();
  useRealtimeNotifications(user?.id);
  const unread = useUnreadCount(user?.id);

  if (!user) return null;

  return (
    <Link
      to="/notifications"
      aria-label={unread ? t("notificationBell.k1", { count: unread }) : t("notificationBell.k2")}
      className={cn(
        "relative grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground transition-colors hover:text-foreground",
        className,
      )}
    >
      <Bell className="size-4" aria-hidden />
      {unread ? (
        indicator === "dot" ? (
          <span
            className="bg-live absolute top-1 right-1 size-2 rounded-full ring-2 ring-[var(--surface,white)]"
            aria-hidden
          />
        ) : (
          <span
            className="bg-live text-live-foreground absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full px-1 text-[0.6rem] font-semibold"
            aria-hidden
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )
      ) : null}
    </Link>
  );
}
