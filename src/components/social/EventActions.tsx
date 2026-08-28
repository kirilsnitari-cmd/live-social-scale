/**
 * Event card actions — the same one-primary-CTA contract as person cards.
 *
 * The label is derived from the participation row: no relationship shows
 * "Join event", a `going` row shows the confirmed state, and destructive
 * actions (leaving) live behind an overflow menu with a confirmation.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";

import {
  CalendarDays,
  Check,
  Clock,
  MapPin,
  MoreHorizontal,
  Navigation,
  Star,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { AddToCalendar } from "@/components/social/AddToCalendar";
import { EnableRemindersCard } from "@/components/social/EnableRemindersCard";
import { ShareEventButton } from "@/components/social/ShareEventButton";
import { eventCalendarUrl } from "@/lib/calendar";
import { Button } from "@/components/ui/button";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useEvent, useSetAttendance } from "@/lib/participation";
import { cn } from "@/lib/utils";

function formatWhen(iso: string) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function EventActions({
  eventId,
  distance,
  onNavigate,
  className,
}: {
  eventId: string;
  distance?: string | null;
  onNavigate?: () => void;
  className?: string;
}) {
  const { user } = useAuth();
  const event = useEvent(eventId, user?.id);
  const attendance = useSetAttendance(eventId, user?.id);
  const [confirmLeave, setConfirmLeave] = useState(false);

  if (event.isLoading) {
    return (
      <div className={cn("space-y-2", className)}>
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-11 w-full rounded-2xl" />
      </div>
    );
  }

  const data = event.data;
  // Demo pins and markers without a backing row simply show nothing extra.
  if (!data) return null;

  const going = data.mine === "going";
  const interested = data.mine === "interested";
  const busy = attendance.isPending;

  const set = (next: Parameters<typeof attendance.mutate>[0], message: string) =>
    attendance.mutate(next, {
      onSuccess: () => toast.success(message),
      onError: (error: Error) => toast.error(error.message),
    });

  const status = data.isHost
    ? "Вы организатор"
    : going
      ? "Вы идёте"
      : interested
        ? "Вам интересно"
        : data.isFull
          ? "Мест больше нет"
          : "Вы ещё не записались";

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.68rem] text-muted-foreground">{status}</p>
        <Link
          to="/event/$eventId"
          params={{ eventId }}
          className="hover:text-live text-[0.68rem] font-semibold text-muted-foreground"
        >
          Подробнее
        </Link>
      </div>

      <div className="grid gap-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <CalendarDays className="size-3.5 text-social" aria-hidden /> {formatWhen(data.starts_at)}
        </span>
        <span className="flex items-center gap-2">
          <MapPin className="size-3.5 text-social" aria-hidden />
          {[data.place, data.city].filter(Boolean).join(" · ")}
          {distance ? ` · ${distance}` : ""}
        </span>
        <span className="flex items-center gap-2">
          <Users className="size-3.5 text-social" aria-hidden />
          {data.going} идут
          {data.capacity ? ` из ${data.capacity}` : ""}
          {data.interested ? ` · ${data.interested} интересуются` : ""}
        </span>
        {data.host ? (
          <span className="flex items-center gap-2">
            <UserRound className="size-3.5 text-social" aria-hidden />
            Организатор: {data.host.display_name ?? "Хост"}
          </span>
        ) : null}
      </div>

      {data.description ? (
        <p className="text-sm text-muted-foreground">{data.description}</p>
      ) : null}

      {data.attendees.length ? (
        <div className="flex -space-x-2">
          {data.attendees.map((person) => (
            <span
              key={person.id}
              title={person.display_name ?? ""}
              className="bg-social/15 text-social grid size-7 place-items-center overflow-hidden rounded-full border border-border text-[0.6rem] font-semibold"
            >
              {person.avatar ? (
                <img
                  loading="lazy"
                  decoding="async"
                  src={person.avatar}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                (person.display_name ?? "?").slice(0, 1).toUpperCase()
              )}
            </span>
          ))}
        </div>
      ) : null}

      {data.isHost ? (
        <Button variant="live" className="w-full" asChild>
          <Link to="/event/$eventId" params={{ eventId }}>
            Управлять событием
          </Link>
        </Button>
      ) : going ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Button variant="glass" className="min-w-0" disabled>
            <Check className="size-4 text-social" /> Вы идёте
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="glass" size="icon" aria-label="Ещё">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass">
              <DropdownMenuItem onSelect={() => set("interested", "Отмечено: интересно")}>
                Перевести в «Интересно»
              </DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onSelect={() => setConfirmLeave(true)}>
                Отменить участие
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="live"
            className="min-w-0"
            disabled={busy || data.isFull}
            onClick={() => set("going", "Вы записались на событие")}
          >
            <Check className="size-4" />
            {data.isFull ? "Мест нет" : busy ? "Сохраняем…" : "Пойду"}
          </Button>
          <Button
            variant="glass"
            className="min-w-0"
            disabled={busy}
            onClick={() =>
              interested ? set(null, "Отметка снята") : set("interested", "Отмечено: интересно")
            }
          >
            <Star className={cn("size-4", interested && "text-live")} />
            {interested ? "Интересно ✓" : "Интересно"}
          </Button>
        </div>
      )}

      {/* One compact secondary row — route, calendar and share appear once each. */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Button variant="glass" size="sm" className="min-w-0" onClick={onNavigate}>
          <Navigation className="size-4" /> Маршрут
        </Button>
        <AddToCalendar
          uid={data.id}
          size="sm"
          className="min-w-0"
          payload={{
            title: data.name,
            start: data.starts_at,
            end: data.ends_at,
            location: [data.place, data.city].filter(Boolean).join(", ") || null,
            description: data.description,
            url: eventCalendarUrl(data.id),
          }}
        />
        <ShareEventButton event={data} className="min-w-0" />
      </div>

      {going || data.isHost ? <EnableRemindersCard /> : null}

      {data.capacity && !data.isFull ? (
        <p className="flex items-center gap-1.5 text-[0.65rem] text-muted-foreground">
          <Clock className="size-3" aria-hidden /> Осталось мест: {data.capacity - data.going}
        </p>
      ) : null}

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent className="glass">
          <AlertDialogHeader>
            <AlertDialogTitle>Отменить участие?</AlertDialogTitle>
            <AlertDialogDescription>
              Вы освободите своё место, и организатор увидит обновлённый список.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Остаться</AlertDialogCancel>
            <AlertDialogAction onClick={() => set(null, "Участие отменено")}>
              Отменить участие
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
