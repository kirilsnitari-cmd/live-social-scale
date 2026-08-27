/**
 * Meetings — the only relationship surface in Live Social.
 *
 * The screen is ordered by distance to an in-person meeting:
 * confirmed meetings first, then invitations awaiting an answer, then
 * mutual his that still need an activity, then raw his. There is no
 * conversation list and no greeting history: nothing here rewards
 * chatting, everything pushes to the next step offline.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, Hand, Map as MapIcon, ShieldBan, Users } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { InteractionActions } from "@/components/social/InteractionActions";
import { AgendaEventCard } from "@/components/social/AgendaEventCard";
import { DemoBadge } from "@/components/dev/DemoBadge";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { openCreate } from "@/components/create/create-store";
import { useAuth } from "@/hooks/useAuth";
import { parseMeetingLabel } from "@/config/meetingActivities";
import { formatMeetingTime } from "@/lib/interaction";
import {
  eventState,
  useAgenda,
  useDeviceLocation,
  useNowTick,
  useRealtimeAgenda,
} from "@/lib/agenda";
import {
  requestKindLabel,
  useBlockUser,
  useInbox,
  useRealtimeInbox,
  useRespondRequest,
  type Connection,
  type ConnectionRequest,
  type PeerProfile,
} from "@/lib/social";

export const Route = createFileRoute("/_authenticated/meetings")({
  head: () => ({
    meta: [
      { title: "Встречи — Live Social" },
      {
        name: "description",
        content:
          "Подтверждённые встречи, приглашения на активности и новые приветы Live Social — путь от карты до встречи офлайн.",
      },
      { property: "og:title", content: "Встречи — Live Social" },
      {
        property: "og:description",
        content: "Live Social доводит знакомство до встречи в реальной жизни, а не до переписки.",
      },
    ],
  }),
  component: MeetingsPage,
});

function Avatar({ peer }: { peer: PeerProfile | null }) {
  return (
    <span className="bg-live/15 text-live grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl text-xs font-semibold">
      {peer?.avatar ? (
        <img
          loading="lazy"
          decoding="async"
          src={peer.avatar}
          alt=""
          className="size-full object-cover"
        />
      ) : (
        (peer?.display_name ?? "??").slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

function MeetingsPage() {
  const { user } = useAuth();
  useRealtimeInbox(user?.id);
  useRealtimeAgenda(user?.id);
  const inbox = useInbox(user?.id);
  const agenda = useAgenda(user?.id);
  const myLocation = useDeviceLocation();
  const respond = useRespondRequest(user?.id);
  const block = useBlockUser(user?.id);

  const data = inbox.data;
  const connections = data?.connections ?? [];

  // "Happening now" = confirmed meeting inside its live window, so the
  // coordination panel is the only thing the user needs on screen.
  // Statuses flip without a refresh when crossing starts_at / ends_at.
  const now = useNowTick();
  const isNow = (c: Connection) => {
    if (c.meeting_status !== "accepted" || !c.meeting_at) return false;
    const at = new Date(c.meeting_at).getTime();
    return at - 60 * 60 * 1000 <= now && now <= at + 3 * 60 * 60 * 1000;
  };

  const happeningNow = connections.filter(isNow);
  const upcoming = connections.filter((c) => c.meeting_status === "accepted" && !isNow(c));
  // A proposal is only actionable for the invited side — the proposer waits.
  const needsMyAnswer = connections.filter(
    (c) => c.meeting_status === "proposed" && c.meeting_proposed_by !== user?.id,
  );
  const awaitingPeer = connections.filter(
    (c) => c.meeting_status === "proposed" && c.meeting_proposed_by === user?.id,
  );
  const readyToPropose = connections.filter(
    (c) => c.meeting_status === "none" || c.meeting_status === "declined",
  );
  const past = connections.filter((c) => c.meeting_status === "completed");

  // Joined + hosted events, split purely by time: everything before `ends_at`
  // stays in Upcoming (upcoming / starting soon / live now), the rest is history.
  const events = agenda.data ?? [];
  const upcomingEvents = events
    .filter((event) => {
      const state = eventState(event);
      return (
        state === "today" ||
        state === "upcoming" ||
        state === "soon" ||
        state === "live" ||
        state === "full"
      );
    })
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  const pastEvents = events.filter((event) => {
    const state = eventState(event);
    return state === "finished" || state === "cancelled";
  });

  const act = (id: string, status: "accepted" | "declined" | "cancelled") =>
    respond.mutate(
      { id, status },
      {
        onSuccess: () =>
          toast.success(
            status === "accepted"
              ? "Взаимно! Предложите встречу"
              : status === "declined"
                ? "Запрос отклонён"
                : "Запрос отменён",
          ),
        onError: (error: Error) => toast.error(error.message),
      },
    );

  const peerIdOf = (c: Connection) => (c.user_a === user?.id ? c.user_b : c.user_a);

  const renderConnection = (c: Connection, showMeetingLink: boolean) => {
    const meeting = parseMeetingLabel(c.meeting_label);
    const when = formatMeetingTime(c.meeting_at);
    return (
      <GlassCard key={c.id} className="space-y-3">
        <div className="flex items-center gap-3">
          <Avatar peer={c.peer} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {c.peer?.display_name ?? "Пользователь"}
              {c.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {c.meeting_status === "none"
                ? "Готовы встретиться — предложите активность"
                : c.meeting_status === "declined"
                  ? "Приглашение отклонено — предложите другое"
                  : `${meeting.activity?.emoji ?? "📍"} ${meeting.title}${when ? ` · ${when}` : ""}`}
            </p>
          </div>
          {showMeetingLink ? (
            <Link
              to="/meeting/$connectionId"
              params={{ connectionId: c.id }}
              aria-label="Карточка встречи"
              className="hover:text-live grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground"
            >
              <CalendarCheck className="size-4" aria-hidden />
            </Link>
          ) : null}
        </div>
        <InteractionActions peerId={peerIdOf(c)} peerName={c.peer?.display_name} />
      </GlassCard>
    );
  };

  return (
    <AppShell title="Встречи" subtitle="От привета до встречи офлайн">
      {inbox.isLoading || agenda.isLoading ? (
        <Section title="Загружаем ваши планы">
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-28 w-full rounded-3xl" />
            ))}
          </div>
        </Section>
      ) : null}

      {/* Incoming meeting proposals sit above everything: they need an answer.
          They appear here through the inbox realtime subscription — no push
          notification is required for the state to be visible. */}
      {needsMyAnswer.length ? (
        <Section title="Требуют действия" hint={`${needsMyAnswer.length}`}>
          <div className="space-y-2">
            {needsMyAnswer.map((c) => (
              <div key={c.id} className="relative">
                <span className="bg-live/15 text-live absolute top-3 right-3 z-10 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold tracking-wide uppercase">
                  приглашение
                </span>
                {renderConnection(c, true)}
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {happeningNow.length ? (
        <Section title="Происходит сейчас">
          <div className="space-y-2">{happeningNow.map((c) => renderConnection(c, true))}</div>
        </Section>
      ) : null}


      <Section
        title="Предстоит"
        hint={
          upcoming.length + upcomingEvents.length
            ? `${upcoming.length + upcomingEvents.length} в планах`
            : undefined
        }
      >
        {upcoming.length || upcomingEvents.length ? (
          <div className="space-y-2">
            {upcomingEvents.map((event) => (
              <AgendaEventCard key={event.id} event={event} myLocation={myLocation} />
            ))}
            {upcoming.map((c) => renderConnection(c, true))}
          </div>
        ) : !inbox.isLoading && !agenda.isLoading ? (
          <EmptyState
            title="В планах пока пусто"
            description="Live Social нужен для встреч в реальности. Откройте карту и присоединяйтесь к тем, кто свободен сейчас."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="live" size="lg" asChild>
                  <Link to="/">
                    <MapIcon className="size-4" aria-hidden /> Открыть карту
                  </Link>
                </Button>
                <Button variant="glass" size="lg" onClick={() => openCreate("meetup")}>
                  <Hand className="size-4" aria-hidden /> Создать встречу
                </Button>
              </div>
            }
          />
        ) : null}
      </Section>

      {awaitingPeer.length ? (
        <Section title="Отправленные приглашения">
          <div className="space-y-2">{awaitingPeer.map((c) => renderConnection(c, true))}</div>
        </Section>
      ) : null}

      {readyToPropose.length ? (
        <Section title="Готовы встретиться">
          <div className="space-y-2">{readyToPropose.map((c) => renderConnection(c, false))}</div>
        </Section>
      ) : null}

      <Section title="Новые приветы">
        {data?.incoming.length ? (
          <div className="space-y-2">
            {data.incoming.map((r) => (
              <GlassCard key={r.id} className="space-y-3">
                <RequestHeader request={r} />
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="live" onClick={() => act(r.id, "accepted")}>
                    {r.kind === "hi" ? (
                      <>
                        <Hand className="size-4" /> Привет в ответ
                      </>
                    ) : (
                      <>
                        <Users className="size-4" /> Принять
                      </>
                    )}
                  </Button>
                  <Button variant="outline" onClick={() => act(r.id, "declined")}>
                    Отклонить
                  </Button>
                </div>
                <button
                  type="button"
                  className="hover:text-live inline-flex items-center gap-1 text-[0.68rem] text-muted-foreground"
                  onClick={() =>
                    block.mutate(r.sender_id, {
                      onSuccess: () => toast.success("Пользователь заблокирован"),
                    })
                  }
                >
                  <ShieldBan className="size-3" aria-hidden /> Заблокировать
                </button>
              </GlassCard>
            ))}
          </div>
        ) : (
          <GlassCard>
            <p className="text-sm text-muted-foreground">
              Пока тихо. Отправьте «Привет» кому-нибудь с карты — и сразу предложите встречу.
            </p>
          </GlassCard>
        )}
      </Section>

      {data?.outgoing.length ? (
        <Section title="Ждут ответа">
          <div className="space-y-2">
            {data.outgoing.map((r) => (
              <GlassCard key={r.id} className="space-y-3">
                <RequestHeader request={r} />
                <Button variant="outline" size="sm" onClick={() => act(r.id, "cancelled")}>
                  Отменить
                </Button>
              </GlassCard>
            ))}
          </div>
        </Section>
      ) : null}

      {past.length || pastEvents.length ? (
        <Section title="Прошедшее">
          {/* History is collapsed by default: the hub is about what happens next. */}
          <details className="glass rounded-3xl px-4 py-3">
            <summary className="cursor-pointer text-sm text-muted-foreground">
              Завершённые планы ({past.length + pastEvents.length})
            </summary>
            <div className="mt-3 space-y-2">
              {pastEvents.map((event) => (
                <AgendaEventCard key={event.id} event={event} myLocation={myLocation} />
              ))}
              {past.map((c) => renderConnection(c, true))}
            </div>
          </details>
        </Section>
      ) : null}
    </AppShell>
  );
}

function RequestHeader({ request }: { request: ConnectionRequest }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar peer={request.peer} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {request.peer?.display_name ?? "Пользователь"}
          {request.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {request.message ?? requestKindLabel[request.kind]}
        </p>
      </div>
    </div>
  );
}
