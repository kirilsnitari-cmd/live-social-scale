/**
 * Agenda event card — a joined event as it appears in t("agendaEventCard.k1").
 *
 * Everything shown here comes from the real participation row: status,
 * counts and remaining capacity. One primary action opens the event, the
 * secondary ones give a route and let the user leave.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, LogOut, MapPin, Navigation, Users } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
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
import { AddToCalendar } from "@/components/social/AddToCalendar";
import { ShareEventButton } from "@/components/social/ShareEventButton";
import { eventCalendarUrl } from "@/lib/calendar";
import { Button } from "@/components/ui/button";

import { GlassCard } from "@/components/ui/section";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import {
  eventState,
  eventStateLabel,
  eventStateTone,
  formatEventRange,
  useNowTick,
  type AgendaEvent,
} from "@/lib/agenda";
import { distanceMeters, formatDistance } from "@/lib/geo";
import { useSetAttendance } from "@/lib/participation";
import { useI18n } from "@/i18n";

export function openRoute(event: Pick<AgendaEvent, "lat" | "lng" | "place" | "city">) {
  const query =
    event.lat != null && event.lng != null
      ? `${event.lat},${event.lng}`
      : [event.place, event.city].filter(Boolean).join(", ");
  window.open(
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`,
    "_blank",
    "noopener,noreferrer",
  );
}

/** Event cover, community cover as fallback, initial as last resort. */
function Cover({ event }: { event: AgendaEvent }) {
  if (event.cover_src) {
    return (
      <img
        src={event.cover_src}
        alt=""
        loading="lazy"
        decoding="async"
        className="size-14 shrink-0 rounded-2xl object-cover"
      />
    );
  }
  return (
    <span
      className="from-live/25 to-social/25 grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br text-lg font-semibold"
      aria-hidden
    >
      {event.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function AgendaEventCard({
  event,
  myLocation,
  featured = false,
}: {
  event: AgendaEvent;
  myLocation?: { lat: number; lng: number } | null;
  featured?: boolean;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const attendance = useSetAttendance(event.id, user?.id);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Status flips on its own when the event starts or ends.
  useNowTick();
  const state = eventState(event);
  const distance =
    myLocation && event.lat != null && event.lng != null
      ? formatDistance(distanceMeters(myLocation, { lat: event.lat, lng: event.lng }))
      : null;

  return (
    <GlassCard className={featured ? "plans-feature-card space-y-3 p-4" : "space-y-3"}>
      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
        {featured && event.cover_src ? (
          <img src={event.cover_src} alt="" loading="lazy" decoding="async" className="size-20 shrink-0 rounded-2xl object-cover min-[390px]:size-24" />
        ) : (
          <Cover event={event} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-semibold text-night-foreground">{event.name}</p>
            <StatusBadge
              tone={eventStateTone[state]}
              className={state === "live" ? "glow-live border-live/60 bg-live/20" : undefined}
              icon={
                state === "live" ? (
                  <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
                ) : undefined
              }
            >
              {eventStateLabel[state]}
            </StatusBadge>
          </div>
          <div className="mt-1 grid min-w-0 gap-1 text-xs text-night-muted">
            <span className="flex min-w-0 items-center gap-2">
              <CalendarDays className="size-3.5 shrink-0 text-soft-blue" aria-hidden />
              <span className="truncate">{formatEventRange(event.starts_at, event.ends_at)}</span>
            </span>
            <span className="flex min-w-0 items-center gap-2">
              <MapPin className="size-3.5 shrink-0 text-soft-blue" aria-hidden />
              <span className="truncate">
                {[event.place, event.city].filter(Boolean).join(" · ")}
                {distance ? ` · ${distance}` : ""}
              </span>
            </span>
            <span className="flex min-w-0 items-center gap-2">
              <Users className="size-3.5 shrink-0 text-soft-blue" aria-hidden />
              <span className="truncate">
                {t("labels.goingCount", { count: event.going })}
                {event.capacity ? t("agendaEventCard.k2", { capacity: event.capacity }) : ""}
                {event.remaining != null
                  ? t("agendaEventCard.k3", { remaining: event.remaining })
                  : ""}
              </span>
            </span>
            {event.community ? (
              <span className="truncate">
                {t("labels.communityLabel")} · {event.community.name}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Link
          to="/event/$eventId"
          params={{ eventId: event.id }}
          className="flex min-w-0 items-center gap-2 text-xs text-night-muted hover:text-night-foreground"
        >
          <span className="bg-live/15 text-live grid size-6 shrink-0 place-items-center overflow-hidden rounded-full text-[0.55rem] font-semibold">
            {event.host?.avatar ? (
              <img
                loading="lazy"
                decoding="async"
                src={event.host.avatar}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              (event.host?.display_name ?? "?").slice(0, 1).toUpperCase()
            )}
          </span>
          <span className="truncate">
            {t("labels.hostLabel", { name: event.host?.display_name ?? t("agendaEventCard.k4") })}
          </span>
        </Link>
        <StatusBadge tone={event.isHost ? "social" : "success"} className="plans-role-badge">
          {event.isHost
            ? t("agendaEventCard.k5")
            : event.mine === "going"
              ? t("agendaEventCard.k6")
              : t("agendaEventCard.k7")}
        </StatusBadge>
      </div>

      {event.attendees.length ? (
        <div className="flex -space-x-2">
          {event.attendees.map((person) => (
            <Link
              key={person.id}
              to="/person/$personId"
              params={{ personId: person.id }}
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
            </Link>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        <Button variant="live" className="w-full" asChild>
          <Link to="/event/$eventId" params={{ eventId: event.id }}>
            {/* Role-aware: hosts manage, everyone else views. */}
            {event.isHost ? t("ui.k53m") : t("ui.k53")}
          </Link>
        </Button>
        {/* One compact utility row: Directions · Calendar · Share. Each keeps a
            stable slot so the calendar pill can switch to its "added" state
            without pushing its neighbours around. */}
        <div className="grid grid-cols-3 gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 min-w-0 px-2 text-xs text-muted-foreground"
            onClick={() => openRoute(event)}
          >
            <Navigation className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{t("markerSheet.k6")}</span>
          </Button>
          <AddToCalendar
            uid={event.id}
            size="sm"
            variant="ghost"
            className="h-9 min-w-0 px-2 text-xs text-muted-foreground"
            payload={{
              title: event.name,
              start: event.starts_at,
              end: event.ends_at,
              location: [event.place, event.city].filter(Boolean).join(", ") || null,
              url: eventCalendarUrl(event.id),
            }}
          />
          <ShareEventButton
            event={event}
            variant="ghost"
            size="sm"
            className="h-9 min-w-0 px-2 text-xs text-muted-foreground"
          />
        </div>
        {event.isHost ? null : (
          <button
            type="button"
            onClick={() => setConfirmLeave(true)}
            className="hover:text-foreground mx-auto flex items-center gap-1.5 text-[0.7rem] text-muted-foreground transition-colors"
          >
            <LogOut className="size-3.5" aria-hidden />
            {t("agendaEventCard.k10")}
          </button>
        )}
      </div>

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent className="glass">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("agendaEventCard.k11")}</AlertDialogTitle>
            <AlertDialogDescription>{t("ui.k54")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("agendaEventCard.k12")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                attendance.mutate(null, {
                  onSuccess: () => toast.success(t("agendaEventCard.k8")),
                  onError: (error: Error) => toast.error(userMessage(error)),
                })
              }
            >
              {t("agendaEventCard.k10")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </GlassCard>
  );
}
