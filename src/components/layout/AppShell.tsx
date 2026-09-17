import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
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
  /**
   * Child pages (a drill-down from Profile, for example) replace the brand mark
   * with a back arrow and hide the root tab bar: one way in, one way out.
   */
  backTo?: "/" | "/communities" | "/profile" | "/meetings" | "/settings";
};

/**
 * Mobile-first app frame: sticky glass header, scrollable body, tab bar.
 * Every module renders inside this shell so the chrome stays identical.
 */
export function AppShell({ title, subtitle, action, children, bleed, backTo }: AppShellProps) {
  return (
    <div className="after-dark relative mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col overflow-x-hidden">
      {title ? (
        <header className="sticky top-0 z-40 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <div className="surface-float flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-night-foreground">
            {backTo ? (
              <Link
                to={backTo}
                aria-label="Back"
                className="grid size-8 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-5" aria-hidden />
              </Link>
            ) : (
              <BrandMark className="size-8" glow alt="" />
            )}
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

      {backTo ? null : <BottomNav />}
      <InstallBanner />
      <SimulatorPanel />
    </div>
  );
}
