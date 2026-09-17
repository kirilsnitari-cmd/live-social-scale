import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarPlus, ChevronRight, ImagePlus, Radio, Users } from "lucide-react";

import type { CreateMode } from "@/components/create/create-store";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { getLocale, useI18n, type TranslateFn } from "@/i18n";
import type { ImportedEventDraft } from "@/lib/event-import";

// Heavy multi-step wizards stay out of the initial bundle: the menu must appear
// the instant "+" is tapped, forms stream in when a flow is picked.
const GoLiveForm = lazy(() =>
  import("@/components/create/GoLiveForm").then((m) => ({ default: m.GoLiveForm })),
);
const EventForm = lazy(() =>
  import("@/components/create/EventForm").then((m) => ({ default: m.EventForm })),
);
const PosterImportForm = lazy(() =>
  import("@/components/create/PosterImportForm").then((m) => ({ default: m.PosterImportForm })),
);
const CommunityForm = lazy(() =>
  import("@/components/create/CommunityForm").then((m) => ({ default: m.CommunityForm })),
);
const BusinessForm = lazy(() =>
  import("@/components/create/BusinessForm").then((m) => ({ default: m.BusinessForm })),
);

function FormFallback() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
    </div>
  );
}

export type { CreateMode };

const options = (
  t: TranslateFn,
): {
  id: Exclude<CreateMode, "menu">;
  title: string;
  hint: string;
  meta: string;
  icon: typeof Radio;
  accent: "live" | "social";
}[] => [
  {
    id: "live",
    title: "Go Live",
    hint: t("createSheet.k1"),
    meta: t("createSheet.k2"),
    icon: Radio,
    accent: "live",
  },
  {
    id: "event",
    title: t("createSheet.k3"),
    hint: t("createSheet.k4"),
    meta: t("createSheet.k5"),
    icon: CalendarPlus,
    accent: "live",
  },
  {
    id: "import-poster",
    title: getLocale().startsWith("ru") ? "Импорт афиши" : "Import poster",
    hint: getLocale().startsWith("ru")
      ? "Загрузите скриншот — данные заполнятся автоматически"
      : "Upload a screenshot and prefill the event",
    meta: getLocale().startsWith("ru") ? "AI" : "AI",
    icon: ImagePlus,
    accent: "live",
  },
  {
    id: "community",
    title: t("createSheet.k6"),
    hint: t("createSheet.k7"),
    meta: t("createSheet.k5"),
    icon: Users,
    accent: "social",
  },
];

const titles = (t: TranslateFn): Record<CreateMode, string> => ({
  menu: t("createSheet.k8"),
  live: "Go Live",
  event: t("createSheet.k9"),
  "import-poster": getLocale().startsWith("ru") ? "Импорт афиши" : "Import poster",
  community: t("createSheet.k10"),
  business: t("createSheet.k11"),
});

const subtitles = (t: TranslateFn): Record<CreateMode, string> => ({
  menu: t("createSheet.k12"),
  live: t("createSheet.k13"),
  event: t("createSheet.k14"),
  "import-poster": getLocale().startsWith("ru")
    ? "Загрузите афишу, затем проверьте данные"
    : "Upload a poster, then review the details",
  community: t("createSheet.k15"),
  business: t("createSheet.k16"),
});

/** Central creation surface behind the "+" button. */
export function CreateSheet({
  open,
  onOpenChange,
  initialMode = "menu",
  requestId = 0,
  presetCommunityId = null,
  presetCommunityName = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: CreateMode;
  requestId?: number;
  /** Community context a flow was opened with (e.g. "+" from a community page). */
  presetCommunityId?: string | null;
  presetCommunityName?: string | null;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<CreateMode>(initialMode);
  const [eventDraft, setEventDraft] = useState<ImportedEventDraft | null>(null);
  // The community context survives the whole sheet session; clearing it is an
  // explicit user choice ("create for the whole city"), never a side effect.
  const [communityId, setCommunityId] = useState<string | null>(presetCommunityId);

  // Re-seed on every open request so deep links land on the right flow.
  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setEventDraft(null);
      setCommunityId(presetCommunityId);
    }
  }, [open, initialMode, presetCommunityId, requestId]);

  useEffect(() => {
    if (open && !user) {
      onOpenChange(false);
      navigate({ to: "/auth" });
    }
  }, [open, user, navigate, onOpenChange]);

  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <span
          className="mx-auto mb-4 block h-1 w-10 rounded-full bg-muted-foreground/30"
          aria-hidden
        />
        <SheetHeader className="mb-5 space-y-1.5 text-left">
          <SheetTitle className="text-gradient-live text-2xl font-semibold tracking-tight">
            {titles(t)[mode]}
          </SheetTitle>
          <p className="text-xs leading-relaxed text-muted-foreground">{subtitles(t)[mode]}</p>
        </SheetHeader>

        {/* Community context, shown once for the whole sheet. */}
        {communityId ? (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-social/40 bg-social/10 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-[0.6rem] font-semibold tracking-wide text-social uppercase">
                {t("ui.k20")}
              </span>
              <span className="block truncate text-sm font-semibold">
                {presetCommunityName || t("createSheet.k6")}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setCommunityId(null)}
              className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-[0.7rem] font-semibold whitespace-nowrap text-muted-foreground"
            >
              {t("ui.k21")}
            </button>
          </div>
        ) : null}

        {mode === "menu" ? (
          <div className="space-y-3 pb-2">
            {options(t).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className="glass flex w-full items-center gap-4 rounded-3xl px-4 py-4.5 text-left transition-all duration-300 hover:brightness-125 active:scale-[0.985]"
                >
                  <span
                    className={
                      item.accent === "live"
                        ? "bg-gradient-live glow-live grid size-12 shrink-0 place-items-center rounded-2xl"
                        : "bg-social/15 text-social grid size-12 shrink-0 place-items-center rounded-2xl"
                    }
                  >
                    <Icon
                      className={
                        item.accent === "live" ? "size-5.5 text-live-foreground" : "size-5.5"
                      }
                      aria-hidden
                    />
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-baseline gap-2">
                      <span className="text-[0.95rem] font-semibold tracking-tight">
                        {item.title}
                      </span>
                      <span className="text-[0.6rem] font-medium tracking-wide text-muted-foreground uppercase">
                        {item.meta}
                      </span>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.hint}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4 pb-2">
            <button
              type="button"
              onClick={() => setMode("menu")}
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {t("ui.k22")}
            </button>
            <Suspense fallback={<FormFallback />}>
              {mode === "live" ? (
                <GoLiveForm
                  onDone={close}
                  presetCommunityId={communityId}
                  presetCommunityName={presetCommunityName}
                />
              ) : null}
              {mode === "event" ? (
                <EventForm
                  onDone={close}
                  presetCommunityId={communityId}
                  initialDraft={eventDraft}
                />
              ) : null}
              {mode === "import-poster" ? (
                <PosterImportForm
                  onDraft={(draft) => {
                    setEventDraft(draft);
                    setMode("event");
                  }}
                />
              ) : null}

              {mode === "community" ? <CommunityForm onDone={close} /> : null}
              {mode === "business" ? <BusinessForm onDone={close} /> : null}
            </Suspense>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
