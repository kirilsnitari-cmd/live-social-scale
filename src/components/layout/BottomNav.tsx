import { Link, useRouterState } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { primaryNav, liveAction } from "@/config/navigation";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const left = primaryNav.slice(0, 2);
  const right = primaryNav.slice(2);

  const renderItem = (item: (typeof primaryNav)[number]) => {
    const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
    const Icon = item.icon;
    return (
      <li key={item.to} className="flex-1">
        <Link
          to={item.to}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[0.62rem] font-medium transition-all duration-300",
            active
              ? item.accent === "live"
                ? "bg-live/12 text-live"
                : "bg-social/12 text-social"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} aria-hidden />
          <span className="tracking-tight">{item.label}</span>
        </Link>
      </li>
    );
  };

  return (
    <nav
      aria-label="Основная навигация"
      className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-lg px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="glass relative flex items-stretch rounded-3xl px-1.5 py-1.5">
        <ul className="flex flex-1 items-stretch">{left.map(renderItem)}</ul>

        <div className="w-16 shrink-0" aria-hidden />
        <Link
          to={liveAction.to}
          aria-label="Создать Live-статус"
          className="bg-gradient-live glow-live absolute -top-5 left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-full ring-4 ring-background/70 transition-transform duration-300 active:scale-95"
        >
          <Plus className="size-6 text-live-foreground" strokeWidth={2.6} aria-hidden />
        </Link>

        <ul className="flex flex-1 items-stretch">{right.map(renderItem)}</ul>
      </div>
    </nav>
  );
}
