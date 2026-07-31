/**
 * Public member profile — organiser or participant of an event.
 *
 * Read-only by design: it shows who the person is before meeting them, and
 * exposes the same interaction contract (Hi → activity) as the map cards.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, MapPin, Users } from "lucide-react";

import { DemoBadge } from "@/components/dev/DemoBadge";
import { InteractionActions } from "@/components/social/InteractionActions";
import { GlassCard, Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { interestLabel } from "@/config/interests";
import { useAuth } from "@/hooks/useAuth";
import { formatEventWhen, usePersonProfile } from "@/lib/agenda";

export const Route = createFileRoute("/_authenticated/person/$personId")({
  head: () => ({
    meta: [
      { title: "Профиль участника — Live Social" },
      {
        name: "description",
        content:
          "Кто этот человек: интересы, сообщества и события, которые он проводит в Live Social.",
      },
      { property: "og:title", content: "Профиль участника — Live Social" },
      {
        property: "og:description",
        content: "Профиль участника Live Social перед встречей в реальной жизни.",
      },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PersonPage,
});

function PersonPage() {
  const { personId } = Route.useParams();
  const { user } = useAuth();
  const person = usePersonProfile(personId);
  const data = person.data;
  const isMe = user?.id === personId;

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-24">
      <header className="glass mb-4 flex items-center gap-3 rounded-3xl px-3 py-3">
        <button
          type="button"
          aria-label="Назад"
          onClick={() => window.history.back()}
          className="grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">
            {data?.display_name ?? "Профиль"}
            {data?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
          </h1>
          <p className="truncate text-xs text-muted-foreground">
            {data?.username ? `@${data.username}` : "Участник Live Social"}
          </p>
        </div>
      </header>

      {person.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-24 w-full rounded-3xl" />
        </div>
      ) : null}

      {!person.isLoading && !data ? (
        <GlassCard>
          <p className="text-sm text-muted-foreground">Профиль недоступен.</p>
        </GlassCard>
      ) : null}

      {data ? (
        <>
          <Section title="О человеке">
            <GlassCard className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="bg-live/15 text-live grid size-16 shrink-0 place-items-center overflow-hidden rounded-3xl text-sm font-semibold">
                  {data.avatar ? (
                    <img
                      loading="lazy"
                      decoding="async"
                      src={data.avatar}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    (data.display_name ?? "??").slice(0, 2).toUpperCase()
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">
                    {data.display_name ?? "Участник"}
                  </p>
                  {data.city ? (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="size-3.5" aria-hidden /> {data.city}
                    </p>
                  ) : null}
                </div>
              </div>
              {data.bio ? <p className="text-sm text-muted-foreground">{data.bio}</p> : null}
              {data.interests?.length ? (
                <div className="flex flex-wrap gap-2">
                  {data.interests.map((id) => (
                    <StatusBadge key={id}>{interestLabel(id)}</StatusBadge>
                  ))}
                </div>
              ) : null}
            </GlassCard>
          </Section>

          {data.communities.length ? (
            <Section title="Сообщества">
              <div className="space-y-2">
                {data.communities.map((community) => (
                  <div
                    key={community.id}
                    className="glass flex items-center gap-3 rounded-3xl px-3 py-2.5"
                  >
                    <Users className="text-social size-4 shrink-0" aria-hidden />
                    <p className="truncate text-sm">{community.name}</p>
                  </div>
                ))}
              </div>
            </Section>
          ) : null}

          {data.hosted.length ? (
            <Section title="Проводит события">
              <div className="space-y-2">
                {data.hosted.map((event) => (
                  <Link
                    key={event.id}
                    to="/event/$eventId"
                    params={{ eventId: event.id }}
                    className="glass flex items-center gap-3 rounded-3xl px-3 py-2.5"
                  >
                    <CalendarDays className="text-live size-4 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{event.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatEventWhen(event.starts_at)} · {event.place}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </Section>
          ) : null}

          {isMe ? null : (
            <Section title="Действия">
              <GlassCard>
                <InteractionActions peerId={personId} peerName={data.display_name} />
              </GlassCard>
            </Section>
          )}
        </>
      ) : null}
    </div>
  );
}
