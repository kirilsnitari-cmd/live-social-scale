import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import { BrandMark } from "@/components/brand/BrandMark";
import { BottomNav } from "@/components/layout/BottomNav";
import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { InstallBanner } from "@/components/settings/InstallApp";
import { useAuth } from "@/hooks/useAuth";
import { useRealtimeNotifications, useUnreadCount } from "@/lib/notifications";

import { cn } from "@/lib/utils";

type AppShellProps = {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  /** Full-bleed surfaces (map) opt out of horizontal padding. */
  bleed?: boolean;
};

/**
 * The bell is part of the shell, not of any single screen: a critical item
 * (event cancelled, meeting proposed) must be reachable from wherever the user
 * happens to be, and it must work without push permission.
 */
function NotificationBell() {
  const { user } = useAuth();
  useRealtimeNotifications(user?.id);
  const unread = useUnreadCount(user?.id);

  if (!user) return null;

  return (
    <Link
      to="/notifications"
      aria-label={unread ? `Уведомления, новых: ${unread}` : "Уведомления"}
      className="relative grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground transition-colors hover:text-foreground"
    >
      <Bell className="size-4" aria-hidden />
      {unread ? (
        <span className="bg-live text-live-foreground absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full px-1 text-[0.6rem] font-semibold">
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}

/**
 * Mobile-first app frame: sticky glass header, scrollable body, tab bar.
 * Every module renders inside this shell so the chrome stays identical.
 */
export function AppShell({ title, subtitle, action, children, bleed }: AppShellProps) {
  return (
    <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col">
      {title ? (
        <header className="sticky top-0 z-40 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <div className="glass flex items-center justify-between gap-2 rounded-3xl px-4 py-3">
            <BrandMark className="size-8" alt="" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-semibold">{title}</h1>
              {subtitle ? (
                <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
              ) : null}
            </div>
            <NotificationBell />
            {action}
          </div>
        </header>
      ) : null}

      <main className={cn("flex-1 pb-28", bleed ? "px-0" : "px-4")}>{children}</main>

      <BottomNav />
      <InstallBanner />
      <SimulatorPanel />
    </div>
  );
}
