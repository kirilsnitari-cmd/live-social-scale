/**
 * Rich event details for signed-in users.
 *
 * Extracted from the old authenticated-only route so the public
 * `/event/$eventId` page can render either this or the signed-out preview
 * without duplicating the interaction UI.
 */
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, LogOut, MapPin, Navigation, Star, Users } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { openRoute } from "@/components/social/AgendaEventCard";
import { ShareEventButton } from "@/components/social/ShareEventButton";
import { CompanySource } from "@/components/social/CompanySource";
import { EventPaymentPanel } from "@/components/social/EventPaymentPanel";
import { WeeklyClasses } from "@/components/social/WeeklyClasses";
import { EventManageSheet } from "@/components/social/EventManageSheet";
import { AddToCalendar } from "@/components/social/AddToCalendar";
import { eventCalendarUrl } from "@/lib/calendar";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import {
  eventState,
  useNowTick,
  eventStateLabel,
  eventStateTone,
  formatEventRange,
  useDeviceLocation,
  useRealtimeAgenda,
} from "@/lib/agenda";
import { distanceMeters, formatDistance } from "@/lib/geo";
import { useEvent, useSetAttendance } from "@/lib/participation";
import { eventShareCardUrl } from "@/lib/share";
import { useI18n } from "@/i18n";

export function EventDetails({ eventId }: { eventId: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  useRealtimeAgenda(user?.id);
  const event = useEvent(eventId, user?.id);
  const attendance = useSetAttendance(eventId, user?.id);
  const myLocation = useDeviceLocation();
  // Keeps Upcoming → Starting soon → Live now → Past accurate without a refresh.
  useNowTick();

  const data = event.data;
  const state = data ? eventState(data) : null;
  const distance =
    data && myLocation && data.lat != null && data.lng != null
      ? formatDistance(distanceMeters(myLocation, { lat: data.lat, lng: data.lng }))
      : null;
  const remaining = data?.capacity != null ? Math.max(0, data.capacity - data.going) : null;

  const set = (next: Parameters<typeof attendance.mutate>[0], message: string) =>
    attendance.mutate(next, {
      onSuccess: () => toast.success(message),
      onError: (error: Error) => toast.error(userMessage(error)),
    });

  return (
    <div className="after-dark mx-auto min-h-[100dvh] w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-24">
      <header className="surface-float mb-4 flex items-center gap-3 rounded-3xl px-3 py-3">
        <Link
          to="/meetings"
          aria-label={t("eventDetails.k1")}
          className="grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{data?.name ?? t("createSheet.k3")}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {data ? formatEventRange(data.starts_at, data.ends_at) : t("eventDetails.k3")}
          </p>
        </div>
        {state ? (
          <StatusBadge tone={eventStateTone[state]}>{eventStateLabel[state]}</StatusBadge>
        ) : null}
      </header>

      {event.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-40 w-full rounded-3xl" />
          <Skeleton className="h-28 w-full rounded-3xl" />
        </div>
      ) : null}

      {!event.isLoading && !data ? (
        <GlassCard>
          <p className="text-sm text-muted-foreground">{t("ui.k94")}</p>
        </GlassCard>
      ) : null}

      {data ? (
        <>
          <CompanySource eventId={eventId} />
          <Section title={t("eventDetails.k4")}>
            <GlassCard className="cream-card space-y-3">
              <img
                src={data.cover_src ?? eventShareCardUrl(data.id)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-52 w-full rounded-2xl object-cover"
              />
              {data.community ? (
                <Link
                  to="/c/$slug"
                  params={{ slug: data.community.slug }}
                  className="hover:text-foreground flex items-center gap-2 text-xs text-muted-foreground"
                >
                  <Users className="text-social size-3.5" aria-hidden />
                  <span className="truncate">
                    {t("labels.communityEvent")} · {data.community.name}
                  </span>
                </Link>
              ) : null}
              <div className="grid gap-1.5 text-xs text-muted-foreground">
                <span className="flex items-center gap-2">
                  <CalendarDays className="text-social size-3.5" aria-hidden />
                  {formatEventRange(data.starts_at, data.ends_at)}
                </span>
                <span className="flex items-center gap-2">
                  <MapPin className="text-social size-3.5" aria-hidden />
                  {[data.place, data.city].filter(Boolean).join(" · ")}
                  {distance ? ` · ${distance}` : ""}
                </span>
                <span className="flex items-center gap-2">
                  <Users className="text-social size-3.5" aria-hidden />
                  {t("labels.goingCount", { count: data.going })}
                  {data.capacity ? t("eventActions.k6", { capacity: data.capacity! }) : ""}
                  {remaining != null ? t("eventDetails.k6", { remaining: remaining! }) : ""}
                </span>
              </div>
              {data.description ? (
                <p className="text-sm text-muted-foreground">{data.description}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone={data.visibility === "public" ? "social" : "warning"}>
                  {data.visibility === "public" ? t("eventDetails.k7") : t("eventDetails.k8")}
                </StatusBadge>
                {data.city ? <StatusBadge>{data.city}</StatusBadge> : null}
              </div>
            </GlassCard>
          </Section>

          <EventPaymentPanel
            eventId={eventId}
            isHost={data.isHost}
            going={data.mine === "going"}
            active={
              data.status === "active" &&
              (data.ends_at
                ? Date.parse(data.ends_at)
                : Date.parse(data.starts_at) + 2 * 60 * 60 * 1000) > Date.now()
            }
            attendees={data.attendees}
          />
          <Section title={t("communityMembersSheet.k2")}>
            <GlassCard>
              <Link
                to="/person/$personId"
                params={{ personId: data.host_id }}
                className="flex items-center gap-3"
              >
                <span className="bg-live/15 text-live grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl text-xs font-semibold">
                  {data.host?.avatar ? (
                    <img
                      loading="lazy"
                      decoding="async"
                      src={data.host.avatar}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    (data.host?.display_name ?? "??").slice(0, 2).toUpperCase()
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {data.host?.display_name ?? t("agendaEventCard.k4")}
                  </p>
                  <p className="text-xs text-muted-foreground">{t("eventDetails.k23")}</p>
                </div>
              </Link>
            </GlassCard>
          </Section>

          <Section
            title={t("communityPage.k2")}
            hint={t("eventDetails.k12", { count: data.going })}
          >
            {data.attendees.length ? (
              <div className="space-y-2">
                {data.attendees.map((person) => (
                  <Link
                    key={person.id}
                    to="/person/$personId"
                    params={{ personId: person.id }}
                    className="glass flex items-center gap-3 rounded-3xl px-3 py-2.5"
                  >
                    <span className="bg-social/15 text-social grid size-9 shrink-0 place-items-center overflow-hidden rounded-2xl text-[0.65rem] font-semibold">
                      {person.avatar ? (
                        <img
                          loading="lazy"
                          decoding="async"
                          src={person.avatar}
                          alt=""
                          className="size-full object-cover"
                        />
                      ) : (
                        (person.display_name ?? "??").slice(0, 2).toUpperCase()
                      )}
                    </span>
                    <p className="truncate text-sm">
                      {person.display_name ?? t("communityActions.k11")}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <GlassCard>
                <p className="text-sm text-muted-foreground">{t("eventDetails.k24")}</p>
              </GlassCard>
            )}
          </Section>

          <Section title={t("eventDetails.k14")}>
            <GlassCard className="space-y-2">
              {data.isHost ? (
                <>
                  <EventManageSheet event={data} />
                  {data.community && data.status === "active" ? (
                    <WeeklyClasses sourceId={data.id} startsAt={data.starts_at} />
                  ) : null}
                </>
              ) : data.mine === "going" ? (
                <Button
                  variant="glass"
                  className="w-full"
                  disabled={attendance.isPending}
                  onClick={() => set(null, t("agendaEventCard.k8"))}
                >
                  <LogOut className="size-4" aria-hidden />
                  {t("ui.k95")}
                </Button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="live"
                    className="min-w-0"
                    disabled={attendance.isPending || data.isFull}
                    onClick={() => set("going", t("eventActions.k11"))}
                  >
                    {data.isFull ? t("eventActions.k12") : t("eventActions.k14")}
                  </Button>
                  <Button
                    variant="glass"
                    className="min-w-0"
                    disabled={attendance.isPending}
                    onClick={() =>
                      data.mine === "interested"
                        ? set(null, t("eventActions.k15"))
                        : set("interested", t("eventActions.k10"))
                    }
                  >
                    <Star className="size-4" aria-hidden />
                    {data.mine === "interested" ? t("eventActions.k16") : t("agendaEventCard.k7")}
                  </Button>
                </div>
              )}

              {/* One compact secondary row: route, calendar, share — each once. */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Button
                  variant="glass"
                  size="sm"
                  className="min-w-0"
                  onClick={() => openRoute(data)}
                >
                  <Navigation className="size-4" aria-hidden />
                  {t("ui.k79")}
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
            </GlassCard>
          </Section>
        </>
      ) : null}
    </div>
  );
}
