import { Link, useRouterState } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { CreateSheet } from "@/components/create/CreateSheet";
import { useCreateLauncher } from "@/components/create/create-store";
import { primaryNav } from "@/config/navigation";
import { useI18n } from "@/i18n";
import { useAuth } from "@/hooks/useAuth";
import { usePendingCount } from "@/lib/social";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Community Map keeps its context in the URL, so the central "+" inherits it
  // instead of dropping the user back into a city-wide creation flow.
  const mapContext = useRouterState({
    select: (s) => {
      const search = s.location.search as { community?: string; cname?: string };
      return {
        communityId: typeof search?.community === "string" ? search.community : null,
        communityName: typeof search?.cname === "string" ? search.cname : null,
      };
    },
  });
  const { user } = useAuth();
  const pending = usePendingCount(user?.id);
  const { t } = useI18n();
  const {
    open: createOpen,
    setOpen: setCreateOpen,
    mode: createMode,
    requestId,
    openMenu,
    presetCommunityId,
    presetCommunityName,
  } = useCreateLauncher();

  const renderItem = (item: (typeof primaryNav)[number]) => {
    const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
    const Icon = item.icon;
    const badge = item.to === "/meetings" ? pending : 0;
    return (
      <li key={item.to}>
        <Link
          to={item.to}
          aria-current={active ? "page" : undefined}
          className={cn(
            "press relative flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[0.62rem] font-medium",
            // Selection is a semantic icon tint plus a small indicator dot —
            // never a large saturated pill.
            active
              ? item.accent === "live"
                ? "text-live"
                : item.accent === "violet"
                  ? "text-violet"
                  : "text-social"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span className="relative">
            <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} aria-hidden />
            {badge > 0 ? (
              <span
                aria-label={t("nav.pendingInvites", { count: badge })}
                className="bg-gradient-live text-live-foreground absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full px-1 text-[0.55rem] leading-4 font-bold"
              >
                {badge > 9 ? "9+" : badge}
              </span>
            ) : null}
          </span>
          <span className={cn("tracking-tight", active && "font-semibold")}>{t(item.labelKey)}</span>
          {active ? (
            <span
              className={cn(
                "absolute -bottom-0.5 h-1 w-4 rounded-full",
                item.accent === "live"
                  ? "bg-live"
                  : item.accent === "violet"
                    ? "bg-violet"
                    : "bg-social",
              )}
              aria-hidden
            />
          ) : null}
        </Link>
      </li>
    );
  };

  return (
    <>
      <nav
        aria-label={t("bottomNav.k1")}
        className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-lg px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        {/* The create "+" is NOT a navigation slot: it is docked into the nav's
            top edge at exact horizontal centre, overlapping by ~50% of its
            height so it grows out of the dock rather than floating free. The
            three destinations keep perfect thirds and are never pushed. */}
        <button
          type="button"
          onClick={() => openMenu(mapContext)}
          aria-label={t("bottomNav.k2")}
          aria-haspopup="dialog"
          aria-expanded={createOpen}
          className="bg-gradient-live glow-brand press-fab ring-background/80 absolute bottom-[calc(100%_-_1.75rem)] left-1/2 z-10 grid size-14 -translate-x-1/2 place-items-center rounded-full ring-2"
        >
          <Plus
            className={cn(
              "text-live-foreground size-6 drop-shadow-sm transition-transform duration-300",
              createOpen && "rotate-45",
            )}
            strokeWidth={2.6}
            aria-hidden
          />
        </button>

        <div className="surface-nav rounded-3xl px-1.5 py-1.5">
          <ul className="grid grid-cols-3 items-stretch">{primaryNav.map(renderItem)}</ul>
        </div>
      </nav>


      <CreateSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        initialMode={createMode}
        requestId={requestId}
        presetCommunityId={presetCommunityId}
        presetCommunityName={presetCommunityName}
      />
    </>
  );
}
