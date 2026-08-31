import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/BrandMark";
import { BottomNav } from "@/components/layout/BottomNav";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { SimulatorPanel } from "@/components/dev/SimulatorPanel";
import { InstallBanner } from "@/components/settings/InstallApp";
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
 * Mobile-first app frame: sticky glass header, scrollable body, tab bar.
 * Every module renders inside this shell so the chrome stays identical.
 */
export function AppShell({ title, subtitle, action, children, bleed }: AppShellProps) {
  return (
    <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col">
      {title ? (
        <header className="sticky top-0 z-40 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <div className="surface-float flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
            <BrandMark className="size-8" alt="" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[1.15rem] font-semibold tracking-tight">{title}</h1>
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
