import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Briefcase, CalendarPlus, ChevronRight, Radio, Users } from "lucide-react";

import { BusinessForm } from "@/components/create/BusinessForm";
import { CommunityForm } from "@/components/create/CommunityForm";
import { EventForm } from "@/components/create/EventForm";
import { GoLiveForm } from "@/components/create/GoLiveForm";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";

export type CreateMode = "menu" | "live" | "event" | "community" | "business";

const options: {
  id: Exclude<CreateMode, "menu">;
  title: string;
  hint: string;
  icon: typeof Radio;
  accent: "live" | "social";
}[] = [
  {
    id: "live",
    title: "Go Live",
    hint: "Я свободен сейчас — покажите меня на карте",
    icon: Radio,
    accent: "live",
  },
  {
    id: "event",
    title: "Создать событие",
    hint: "Место, время и сколько человек ждём",
    icon: CalendarPlus,
    accent: "live",
  },
  {
    id: "community",
    title: "Создать сообщество",
    hint: "Люди с общим интересом в городе",
    icon: Users,
    accent: "social",
  },
  {
    id: "business",
    title: "Бизнес",
    hint: "Место, предложение или акция",
    icon: Briefcase,
    accent: "social",
  },
];

const titles: Record<CreateMode, string> = {
  menu: "Go Live",
  live: "Go Live",
  event: "Новое событие",
  community: "Новое сообщество",
  business: "Бизнес",
};

const subtitles: Record<CreateMode, string> = {
  menu: "Всё начинается с действия в реальном мире",
  live: "Появитесь на живой карте прямо сейчас",
  event: "Событие увидят люди рядом",
  community: "Соберите своих в Лимассоле",
  business: "Ваше место на живой карте города",
};

/** Central creation surface behind the "+" button. */
export function CreateSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<CreateMode>("menu");

  useEffect(() => {
    if (open) setMode("menu");
  }, [open]);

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
        className="mx-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <span
          className="mx-auto mb-3 block h-1 w-10 rounded-full bg-muted-foreground/30"
          aria-hidden
        />
        <SheetHeader className="mb-4 space-y-1 text-left">
          <SheetTitle className="text-gradient-live text-2xl font-semibold">
            {titles[mode]}
          </SheetTitle>
          <p className="text-xs text-muted-foreground">{subtitles[mode]}</p>
        </SheetHeader>

        {mode === "menu" ? (
          <div className="space-y-2.5 pb-2">
            {options.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className="glass flex w-full items-center gap-3 rounded-3xl px-4 py-4 text-left transition-all duration-300 active:scale-[0.99]"
                >
                  <span
                    className={
                      item.accent === "live"
                        ? "bg-gradient-live grid size-11 shrink-0 place-items-center rounded-2xl"
                        : "bg-social/15 text-social grid size-11 shrink-0 place-items-center rounded-2xl"
                    }
                  >
                    <Icon
                      className={
                        item.accent === "live" ? "size-5 text-live-foreground" : "size-5"
                      }
                      aria-hidden
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{item.title}</span>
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
          <div className="space-y-3 pb-2">
            {mode !== "live" ? null : null}
            <button
              type="button"
              onClick={() => setMode("menu")}
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              ← Все действия
            </button>
            {mode === "live" ? <GoLiveForm onDone={close} /> : null}
            {mode === "event" ? <EventForm onDone={close} /> : null}
            {mode === "community" ? <CommunityForm onDone={close} /> : null}
            {mode === "business" ? <BusinessForm onDone={close} /> : null}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
