/**
 * Event details — the rich view behind a joined or discovered event.
 *
 * Everything the user needs before showing up in person: organiser,
 * participants, description, venue, capacity and navigation. There is
 * deliberately no event chat: Live Social coordinates, it does not message.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, LogOut, MapPin, Navigation, Star, Users } from "lucide-react";
import { toast } from "sonner";

import { openRoute } from "@/components/social/AgendaEventCard";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import {
  eventState,
  eventStateLabel,
  eventStateTone,
  formatEventWhen,
  useDeviceLocation,
  useRealtimeAgenda,
} from "@/lib/agenda";
import { distanceMeters, formatDistance } from "@/lib/geo";
import { useEvent, useSetAttendance } from "@/lib/participation";

export const Route = createFileRoute("/_authenticated/event/$eventId")({
  head: () => ({
    meta: [
      { title: "Событие — Live Social" },
      {
        name: "description",
        content:
          "Организатор, участники, место и время события Live Social — всё, чтобы прийти и встретиться офлайн.",
      },
      { property: "og:title", content: "Событие — Live Social" },
      {
        property: "og:description",
        content: "Живые планы Live Social: событие, участники и маршрут до места встречи.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EventPage,
});

function EventPage() {
  const { eventId } = Route.useParams();
  const { user } = useAuth();
  useRealtimeAgenda(user?.id);
  const event = useEvent(eventId, user?.id);
  const attendance = useSetAttendance(eventId, user?.id);
  const myLocation = useDeviceLocation();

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
      onError: (error: Error) => toast.error(error.message),
    });

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-24">
      <header className="glass mb-4 flex items-center gap-3 rounded-3xl px-3 py-3">
        <Link
          to="/meetings"
          aria-label="Назад к встречам"
          className="grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{data?.name ?? "Событие"}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {data ? formatEventWhen(data.starts_at) : "Загружаем…"}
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
          <p className="text-sm text-muted-foreground">
            Событие недоступно: оно приватное, отменено или удалено организатором.
          </p>
        </GlassCard>
      ) : null}

      {data ? (
        <>
          <Section title="О событии">
            <GlassCard className="space-y-3">
              <div className="from-live/25 to-social/25 grid h-28 place-items-center rounded-2xl bg-gradient-to-br text-3xl font-semibold">
                {data.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="grid gap-1.5 text-xs text-muted-foreground">
                <span className="flex items-center gap-2">
                  <CalendarDays className="text-social size-3.5" aria-hidden />
                  {formatEventWhen(data.starts_at)}
                </span>
                <span className="flex items-center gap-2">
                  <MapPin className="text-social size-3.5" aria-hidden />
                  {[data.place, data.city].filter(Boolean).join(" · ")}
                  {distance ? ` · ${distance}` : ""}
                </span>
                <span className="flex items-center gap-2">
                  <Users className="text-social size-3.5" aria-hidden />
                  {data.going} идут
                  {data.capacity ? ` из ${data.capacity}` : ""}
                  {remaining != null ? ` · осталось мест: ${remaining}` : ""}
                </span>
              </div>
              {data.description ? (
                <p className="text-sm text-muted-foreground">{data.description}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone={data.visibility === "public" ? "social" : "warning"}>
                  {data.visibility === "public" ? "Открытое событие" : "Только по приглашению"}
                </StatusBadge>
                {data.lat != null && data.lng != null ? (
                  <StatusBadge>
                    {data.lat.toFixed(4)}, {data.lng.toFixed(4)}
                  </StatusBadge>
                ) : null}
              </div>
            </GlassCard>
          </Section>

          <Section title="Организатор">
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
                    {data.host?.display_name ?? "Хост"}
                  </p>
                  <p className="text-xs text-muted-foreground">Открыть профиль организатора</p>
                </div>
              </Link>
            </GlassCard>
          </Section>

          <Section title="Участники" hint={`${data.going} идут`}>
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
                    <p className="truncate text-sm">{person.display_name ?? "Участник"}</p>
                  </Link>
                ))}
              </div>
            ) : (
              <GlassCard>
                <p className="text-sm text-muted-foreground">Пока никто не записался.</p>
              </GlassCard>
            )}
          </Section>

          <Section title="Действия">
            <GlassCard className="space-y-2">
              <Button variant="live" className="w-full" onClick={() => openRoute(data)}>
                <Navigation className="size-4" aria-hidden /> Открыть навигацию
              </Button>
              {data.isHost ? (
                <p className="text-xs text-muted-foreground">
                  Вы организатор — участие отменить нельзя.
                </p>
              ) : data.mine === "going" ? (
                <Button
                  variant="glass"
                  className="w-full"
                  disabled={attendance.isPending}
                  onClick={() => set(null, "Участие отменено")}
                >
                  <LogOut className="size-4" aria-hidden /> Отменить участие
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button
                    variant="live"
                    className="flex-1"
                    disabled={attendance.isPending || data.isFull}
                    onClick={() => set("going", "Вы записались на событие")}
                  >
                    {data.isFull ? "Мест нет" : "Пойду"}
                  </Button>
                  <Button
                    variant="glass"
                    className="flex-1"
                    disabled={attendance.isPending}
                    onClick={() =>
                      data.mine === "interested"
                        ? set(null, "Отметка снята")
                        : set("interested", "Отмечено: интересно")
                    }
                  >
                    <Star className="size-4" aria-hidden />
                    {data.mine === "interested" ? "Интересно ✓" : "Интересно"}
                  </Button>
                </div>
              )}
            </GlassCard>
          </Section>
        </>
      ) : null}
    </div>
  );
}
