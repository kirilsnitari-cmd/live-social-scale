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

  // Map on the left of the central "+", Meetings and Profile on the right.
  const left = primaryNav.slice(0, 1);
  const right = primaryNav.slice(1);

  const renderItem = (item: (typeof primaryNav)[number]) => {
    const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
    const Icon = item.icon;
    const badge = item.to === "/meetings" ? pending : 0;
    return (
      <li key={item.to} className="flex-1">
        <Link
          to={item.to}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[0.62rem] font-medium transition-all duration-300",
            // Selection is a category tint, not a large saturated pill.
            active
              ? item.accent === "live"
                ? "text-live"
                : "text-social"
              : "text-muted-foreground hover:text-foreground",
          )}

        >
          <span className="relative">
            <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} aria-hidden />
            {badge > 0 ? (
              <span
                aria-label={t("nav.pendingInvites", { count: badge })}
                className="bg-gradient-live text-live-foreground absolute -right-2.5 -top-1.5 grid min-w-4 place-items-center rounded-full px-1 text-[0.55rem] font-bold leading-4"
              >
                {badge > 9 ? "9+" : badge}
              </span>
            ) : null}
          </span>
          <span className="tracking-tight">{t(item.labelKey)}</span>
          {active ? (
            <span
              className={cn(
                "absolute -bottom-0.5 size-1 rounded-full",
                item.accent === "live" ? "bg-live" : "bg-social",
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
        <div className="surface-nav relative flex items-stretch rounded-3xl px-1.5 py-1.5">
          <ul className="flex flex-1 items-stretch">{left.map(renderItem)}</ul>

          <div className="w-16 shrink-0" aria-hidden />
          <button
            type="button"
            onClick={() => openMenu(mapContext)}
            aria-label={t("bottomNav.k2")}
            aria-haspopup="dialog"
            aria-expanded={createOpen}
            className="bg-gradient-live glow-brand absolute -top-5 left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-full ring-4 ring-surface/80 transition-transform duration-300 active:scale-95"
          >

            <Plus
              className={cn(
                "size-6 text-live-foreground transition-transform duration-300",
                createOpen && "rotate-45",
              )}
              strokeWidth={2.6}
              aria-hidden
            />
          </button>

          <ul className="flex flex-1 items-stretch">{right.map(renderItem)}</ul>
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
