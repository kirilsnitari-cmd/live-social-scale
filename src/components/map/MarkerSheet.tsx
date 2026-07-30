import { useNavigate } from "@tanstack/react-router";
import { Bookmark, Compass, Flag, Hand, MessageCircle, Share2, ShieldBan, Users } from "lucide-react";
import { toast } from "sonner";

import { interestLabel } from "@/config/interests";

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  useBlockUser,
  useConnectionWith,
  usePendingWith,
  useReportUser,
  useSendRequest,
} from "@/lib/social";
import { formatDistance, formatRemaining, type MapMarker } from "@/lib/geo";
import { distanceMeters } from "@/lib/geo";
import { cn } from "@/lib/utils";

const kindLabel: Record<MapMarker["kind"], string> = {
  person: "Человек в эфире",
  place: "Место",
  community: "Сообщество",
  event: "Событие",
};


/** Quick-action bottom sheet — opens on any marker tap. */
export function MarkerSheet({
  marker,
  origin,
  onOpenChange,
}: {
  marker: MapMarker | null;
  origin: { lat: number; lng: number };
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const peerId = marker?.kind === "person" ? (marker.userId ?? null) : null;
  const connection = useConnectionWith(user?.id, peerId);
  const pending = usePendingWith(user?.id, peerId);
  const outgoingPending = pending?.direction === "outgoing";
  const incomingPending = pending?.direction === "incoming";
  const sendRequest = useSendRequest(user?.id);
  const block = useBlockUser(user?.id);
  const report = useReportUser(user?.id);
  const busy = sendRequest.isPending;

  const act = (kind: "hi" | "join") => {
    if (!peerId || busy) return;
    sendRequest.mutate(
      {
        recipient: peerId,
        kind,
        liveStatusId: marker?.kind === "person" ? marker.id : null,
      },
      {
        onSuccess: (result) => {
          if (result?.status === "accepted") {
            toast.success("Взаимно! Чат открыт", {
              description: "Найдите его во «Входящих».",
            });
          } else {
            toast.success(
              kind === "hi" ? "Привет отправлен" : "Запрос на присоединение отправлен",
              { description: "Ответ придёт во «Входящие»." },
            );
          }
        },
        onError: (error: Error) => toast.error(error.message),
      },
    );
  };

  // Person markers carry a deliberately fuzzed position, so distance is approximate.
  const distance = marker
    ? `${marker.kind === "person" ? "~" : ""}${formatDistance(distanceMeters(origin, marker))}`
    : null;
  const remaining = formatRemaining(marker?.expiresAt);


  return (
    <Drawer open={Boolean(marker)} onOpenChange={onOpenChange}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {marker ? (
          <div className="space-y-5 pt-2">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl text-base font-semibold",
                  marker.accent === "live"
                    ? "bg-live/15 text-live glow-live"
                    : "bg-social/15 text-social glow-social",
                )}
                aria-hidden
              >
                {marker.image ? (
                  <img src={marker.image} alt="" className="size-full object-cover" />
                ) : (
                  marker.title.slice(0, 2).toUpperCase()
                )}
              </span>
              <div className="min-w-0 flex-1">
                <DrawerTitle className="truncate text-base">{marker.title}</DrawerTitle>
                <p className="truncate text-sm text-muted-foreground">{marker.activity}</p>
                <p className="truncate text-xs text-muted-foreground">{marker.intention}</p>
              </div>
              <span
                className={cn(
                  "shrink-0 self-start rounded-full px-2.5 py-1 text-[0.6rem] font-medium",
                  marker.accent === "live" ? "bg-live/15 text-live" : "bg-social/15 text-social",
                )}
              >
                {kindLabel[marker.kind]}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 text-[0.7rem] text-muted-foreground">
              <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                <Compass className="size-3.5 text-social" aria-hidden /> {distance}
              </span>
              {remaining ? (
                <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                  <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
                  {remaining}
                </span>
              ) : null}
            </div>

            {marker.bio ? (
              <p className="text-sm text-muted-foreground">{marker.bio}</p>
            ) : null}

            {marker.interests?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {marker.interests.slice(0, 6).map((id) => (
                  <span
                    key={id}
                    className="glass rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground"
                  >
                    {interestLabel(id)}
                  </span>
                ))}
              </div>
            ) : null}

            {marker.kind === "person" && peerId && peerId !== user?.id ? (
              <>
                {connection ? (
                  <Button
                    variant="social"
                    className="w-full"
                    onClick={() => {
                      onOpenChange(false);
                      void navigate({
                        to: "/chat/$connectionId",
                        params: { connectionId: connection.id },
                      });
                    }}
                  >
                    <MessageCircle className="size-4" /> Открыть чат
                  </Button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="live"
                      className="w-full"
                      disabled={busy || outgoingPending}
                      onClick={() => act("hi")}
                    >
                      <Hand className="size-4" />
                      {incomingPending ? "Привет в ответ" : outgoingPending ? "Отправлено" : "Say Hi"}
                    </Button>
                    <Button
                      variant="social"
                      className="w-full"
                      disabled={busy || outgoingPending}
                      onClick={() => act("join")}
                    >
                      <Users className="size-4" /> Присоединиться
                    </Button>
                  </div>
                )}
                <p className="text-[0.65rem] text-muted-foreground">
                  Точные координаты не передаются. Место встречи можно отправить в чате после
                  взаимного согласия.
                </p>
              </>
            ) : null}

            <div className="grid grid-cols-3 gap-2">
              <SheetAction
                icon={Share2}
                label="Поделиться"
                onClick={() => toast.success("Ссылка скопирована")}
              />
              <SheetAction
                icon={ShieldBan}
                label="Заблокировать"
                disabled={!peerId}
                onClick={() =>
                  peerId &&
                  block.mutate(peerId, {
                    onSuccess: () => {
                      toast.success("Пользователь заблокирован");
                      onOpenChange(false);
                    },
                  })
                }
              />
              <SheetAction
                icon={Flag}
                label="Пожаловаться"
                disabled={!peerId}
                onClick={() => {
                  if (!peerId) return;
                  const reason = window.prompt("Что произошло? Опишите коротко");
                  if (!reason?.trim()) return;
                  report.mutate(
                    { peerId, reason },
                    { onSuccess: () => toast.success("Жалоба отправлена") },
                  );
                }}
              />
            </div>

          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

function SheetAction({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: typeof Share2;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="glass flex flex-col items-center gap-1.5 rounded-2xl py-3 text-[0.68rem] text-muted-foreground transition-colors duration-300 hover:text-foreground disabled:opacity-40"
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  );

}
