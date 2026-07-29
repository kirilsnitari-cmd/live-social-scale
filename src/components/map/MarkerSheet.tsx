import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Bookmark, MessageCircle, Share2, UserPlus, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export type MapMarker = {
  id: string;
  kind: "person" | "place" | "community" | "event";
  title: string;
  subtitle: string;
  meta?: string;
  accent: "live" | "social";
  top: number;
  left: number;
};

const kindLabel: Record<MapMarker["kind"], string> = {
  person: "Человек в эфире",
  place: "Место",
  community: "Сообщество",
  event: "Событие",
};

/** Quick-action bottom sheet — opens on any marker tap. */
export function MarkerSheet({
  marker,
  onOpenChange,
}: {
  marker: MapMarker | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Drawer open={Boolean(marker)} onOpenChange={onOpenChange}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {marker ? (
          <div className="space-y-5 pt-2">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "grid size-14 shrink-0 place-items-center rounded-2xl text-base font-semibold",
                  marker.accent === "live"
                    ? "bg-live/15 text-live glow-live"
                    : "bg-social/15 text-social glow-social",
                )}
                aria-hidden
              >
                {marker.title.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0">
                <DrawerTitle className="truncate text-base">{marker.title}</DrawerTitle>
                <p className="truncate text-sm text-muted-foreground">{marker.subtitle}</p>
                {marker.meta ? (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{marker.meta}</p>
                ) : null}
              </div>
              <span
                className={cn(
                  "ml-auto shrink-0 rounded-full px-2.5 py-1 text-[0.6rem] font-medium",
                  marker.accent === "live" ? "bg-live/15 text-live" : "bg-social/15 text-social",
                )}
              >
                {kindLabel[marker.kind]}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button variant="live" className="w-full">
                <MessageCircle className="size-4" /> Написать
              </Button>
              <Button variant="social" className="w-full">
                <Users className="size-4" /> Присоединиться
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <SheetAction icon={UserPlus} label="Пригласить" />
              <SheetAction icon={Share2} label="Поделиться" />
              <SheetAction icon={Bookmark} label="Сохранить" />
            </div>

            <Button variant="glass" className="w-full">
              Открыть профиль
            </Button>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

function SheetAction({ icon: Icon, label }: { icon: typeof Share2; label: string }) {
  return (
    <button
      type="button"
      className="glass flex flex-col items-center gap-1.5 rounded-2xl py-3 text-[0.68rem] text-muted-foreground transition-colors duration-300 hover:text-foreground"
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  );
}
