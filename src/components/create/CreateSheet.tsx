import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Briefcase, CalendarPlus, ChevronRight, Coffee, Radio, Users } from "lucide-react";

import type { CreateMode } from "@/components/create/create-store";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";

// Heavy multi-step wizards stay out of the initial bundle: the menu must appear
// the instant "+" is tapped, forms stream in when a flow is picked.
const GoLiveForm = lazy(() =>
  import("@/components/create/GoLiveForm").then((m) => ({ default: m.GoLiveForm })),
);
const EventForm = lazy(() =>
  import("@/components/create/EventForm").then((m) => ({ default: m.EventForm })),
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

const options: {
  id: Exclude<CreateMode, "menu">;
  title: string;
  hint: string;
  meta: string;
  icon: typeof Radio;
  accent: "live" | "social";
}[] = [
  {
    id: "live",
    title: "Go Live",
    hint: "Я свободен сейчас — покажите меня на карте",
    meta: "20 секунд",
    icon: Radio,
    accent: "live",
  },
  {
    id: "meetup",
    title: "Мини-встреча",
    hint: "Быстрое приглашение на кофе или прогулку рядом",
    meta: "30 секунд",
    icon: Coffee,
    accent: "live",
  },
  {
    id: "event",
    title: "Событие",
    hint: "Место, время и сколько человек ждём",
    meta: "5 шагов",
    icon: CalendarPlus,
    accent: "live",
  },
  {
    id: "community",
    title: "Сообщество",
    hint: "Люди с общим интересом в городе",
    meta: "5 шагов",
    icon: Users,
    accent: "social",
  },
  {
    id: "business",
    title: "Бизнес",
    hint: "Место, предложение или акция",
    meta: "Для владельцев",
    icon: Briefcase,
    accent: "social",
  },
];

const titles: Record<CreateMode, string> = {
  menu: "Что создаём?",
  live: "Go Live",
  meetup: "Мини-встреча",
  event: "Новое событие",
  community: "Новое сообщество",
  business: "Бизнес",
};

const subtitles: Record<CreateMode, string> = {
  menu: "Всё начинается с действия в реальном мире",
  live: "Появитесь на живой карте прямо сейчас",
  meetup: "Одно предложение — и люди рядом откликнутся",
  event: "Событие увидят люди рядом",
  community: "Соберите своих рядом",
  business: "Ваше место на живой карте города",
};

/** Central creation surface behind the "+" button. */
export function CreateSheet({
  open,
  onOpenChange,
  initialMode = "menu",
  requestId = 0,
  presetCommunityId = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: CreateMode;
  requestId?: number;
  /** Community context a flow was opened with (e.g. "+" from a community page). */
  presetCommunityId?: string | null;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<CreateMode>(initialMode);

  // Re-seed on every open request so deep links land on the right flow.
  useEffect(() => {
    if (open) setMode(initialMode);
  }, [open, initialMode, requestId]);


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
            {titles[mode]}
          </SheetTitle>
          <p className="text-xs leading-relaxed text-muted-foreground">{subtitles[mode]}</p>
        </SheetHeader>

        {mode === "menu" ? (
          <div className="space-y-3 pb-2">
            {options.map((item) => {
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
              ← Все действия
            </button>
            <Suspense fallback={<FormFallback />}>
              {mode === "live" ? (
                <GoLiveForm onDone={close} presetCommunityId={presetCommunityId} />
              ) : null}
              {mode === "meetup" ? (
                <GoLiveForm onDone={close} variant="meetup" presetCommunityId={presetCommunityId} />
              ) : null}
              {mode === "event" ? (
                <EventForm onDone={close} presetCommunityId={presetCommunityId} />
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
