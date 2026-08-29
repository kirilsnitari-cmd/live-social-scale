/**
 * Event card actions — the same one-primary-CTA contract as person cards.
 *
 * The label is derived from the participation row: no relationship shows
 * "Join event", a `going` row shows the confirmed state, and destructive
 * actions (leaving) live behind an overflow menu with a confirmation.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";

import { userMessage } from "@/lib/errors";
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
import { useI18n, systemIntlLocale } from "@/i18n";

function formatWhen(iso: string) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(systemIntlLocale(), {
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
  const { t } = useI18n();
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
      onError: (error: Error) => toast.error(userMessage(error)),
    });

  const status = data.isHost
    ? t("agendaEventCard.k5")
    : going
      ? t("agendaEventCard.k6")
      : interested
        ? t("eventActions.k3")
        : data.isFull
          ? t("eventActions.k4")
          : t("eventActions.k5");

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.68rem] text-muted-foreground">{status}</p>
        <Link
          to="/event/$eventId"
          params={{ eventId }}
          className="hover:text-live text-[0.68rem] font-semibold text-muted-foreground"
        >
          {t("ui.k75")}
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
          {t("labels.goingCount", { count: data.going })}
          {data.capacity ? t("eventActions.k6", { capacity: data.capacity! }) : ""}
          {data.interested ? t("eventActions.k7", { count: data.interested }) : ""}
        </span>
        {data.host ? (
          <span className="flex items-center gap-2">
            <UserRound className="size-3.5 text-social" aria-hidden />
            {t("labels.hostLabel", { name: data.host.display_name ?? t("agendaEventCard.k4") })}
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
            {t("ui.k76")}
          </Link>
        </Button>
      ) : going ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Button variant="glass" className="min-w-0" disabled>
            <Check className="size-4 text-social" />
            {t("agendaEventCard.k6")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="glass" size="icon" aria-label={t("communityActions.k5")}>
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass">
              <DropdownMenuItem onSelect={() => set("interested", t("eventActions.k10"))}>
                {t("ui.k77")}
              </DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onSelect={() => setConfirmLeave(true)}>
                {t("ui.k78")}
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
            onClick={() => set("going", t("eventActions.k11"))}
          >
            <Check className="size-4" />
            {data.isFull
              ? t("eventActions.k12")
              : busy
                ? t("eventActions.k13")
                : t("eventActions.k14")}
          </Button>
          <Button
            variant="glass"
            className="min-w-0"
            disabled={busy}
            onClick={() =>
              interested
                ? set(null, t("eventActions.k15"))
                : set("interested", t("eventActions.k10"))
            }
          >
            <Star className={cn("size-4", interested && "text-live")} />
            {interested ? t("eventActions.k16") : t("agendaEventCard.k7")}
          </Button>
        </div>
      )}

      {/* One compact utility row, matching the Meetings event card: Directions ·
          Calendar · Share stay side by side even at 360px, never stacked as
          three dominant full-width buttons. */}
      <div className="grid grid-cols-3 gap-1.5">
        <Button
          variant="glass"
          size="sm"
          className="min-w-0 px-2 text-[0.7rem]"
          onClick={onNavigate}
        >
          <Navigation className="size-4 shrink-0" />
          <span className="truncate">{t("ui.k79")}</span>
        </Button>
        <AddToCalendar
          uid={data.id}
          size="sm"
          className="min-w-0 px-2 text-[0.7rem]"
          payload={{
            title: data.name,
            start: data.starts_at,
            end: data.ends_at,
            location: [data.place, data.city].filter(Boolean).join(", ") || null,
            description: data.description,
            url: eventCalendarUrl(data.id),
          }}
        />
        <ShareEventButton event={data} className="min-w-0 px-2 text-[0.7rem]" />
      </div>

      {data.capacity && !data.isFull ? (
        <p className="flex items-center gap-1.5 text-[0.65rem] text-muted-foreground">
          <Clock className="size-3" aria-hidden />{" "}
          {t("labels.seatsLeft", { count: data.capacity - data.going })}
        </p>
      ) : null}

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent className="glass">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("agendaEventCard.k11")}</AlertDialogTitle>
            <AlertDialogDescription>{t("ui.k80")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("agendaEventCard.k12")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => set(null, t("agendaEventCard.k8"))}>
              {t("ui.k78")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
