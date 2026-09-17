/**
 * Meetings — the only relationship surface in LiveSocial.
 *
 * The screen is ordered by distance to an in-person meeting:
 * confirmed meetings first, then invitations awaiting an answer, then
 * mutual his that still need an activity, then raw his. There is no
 * conversation list and no greeting history: nothing here rewards
 * chatting, everything pushes to the next step offline.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, Hand, Map as MapIcon, ShieldBan, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { AppShell } from "@/components/layout/AppShell";
import { InteractionActions } from "@/components/social/InteractionActions";
import { AgendaEventCard } from "@/components/social/AgendaEventCard";
import { DemoBadge } from "@/components/dev/DemoBadge";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { parseMeetingLabel } from "@/config/meetingActivities";
import { formatMeetingTime } from "@/lib/interaction";
import { useI18n, translate, getLocale } from "@/i18n";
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
      { title: translate(getLocale(), "meetings.k1") },
      {
        name: "description",
        content: translate(getLocale(), "meetings.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "meetings.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "meetings.k3"),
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
  const { t } = useI18n();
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
  // A confirmed meeting with a change waiting for *my* answer is actionable,
  // so it must not sit quietly in Upcoming.
  const awaitsMyChangeAnswer = (c: Connection) =>
    Boolean(c.proposal_by) && c.proposal_by !== user?.id;
  const upcoming = connections.filter(
    (c) => c.meeting_status === "accepted" && !isNow(c) && !awaitsMyChangeAnswer(c),
  );
  // A proposal is only actionable for the invited side — the proposer waits.
  // The same rule applies to a suggested change of time or place.
  const needsMyAnswer = connections.filter(
    (c) =>
      (c.meeting_status === "proposed" && c.meeting_proposed_by !== user?.id) ||
      (c.meeting_status === "accepted" && awaitsMyChangeAnswer(c)),
  );

  // Declined proposals belong to history — never to an actionable section.
  const history = connections.filter(
    (c) => c.meeting_status === "completed" || c.meeting_status === "declined",
  );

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
              ? t("interactionActions.k5")
              : status === "declined"
                ? t("interactionActions.k8")
                : t("interactionActions.k9"),
          ),
        onError: (error: Error) => toast.error(userMessage(error)),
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
              {c.peer?.display_name ?? t("meetings.k7")}
              {c.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {c.meeting_status === "none"
                ? t("meetings.k8")
                : c.meeting_status === "declined"
                  ? t("meetings.k9")
                  : `${meeting.activity?.emoji ?? "📍"} ${meeting.title}${when ? ` · ${when}` : ""}`}
            </p>
          </div>
          {showMeetingLink ? (
            <Link
              to="/meeting/$connectionId"
              params={{ connectionId: c.id }}
              aria-label={t("meetings.k10")}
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
    <AppShell title={t("meetings.plansTitle")} subtitle={t("meetings.k12")}>
      {inbox.isLoading || agenda.isLoading ? (
        <Section title={t("meetings.k13")}>
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-28 w-full rounded-3xl" />
            ))}
          </div>
        </Section>
      ) : null}

      {/* REQUIRES ACTION — incoming proposals and new hellos, nothing else.
          They arrive through the inbox realtime subscription. */}
      {needsMyAnswer.length || data?.incoming.length ? (
        <Section
          title={t("meetings.k14")}
          hint={`${needsMyAnswer.length + (data?.incoming.length ?? 0)}`}
        >
          <div className="space-y-2">
            {needsMyAnswer.map((c) => (
              <div key={c.id} className="relative">
                <span className="bg-live/15 text-live absolute top-3 right-3 z-10 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold tracking-wide uppercase">
                  {t("labels.invitation")}
                </span>
                {renderConnection(c, true)}
              </div>
            ))}
            {(data?.incoming ?? []).map((r) => (
              <GlassCard key={r.id} className="space-y-3">
                <RequestHeader request={r} />
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="live" className="min-w-0" onClick={() => act(r.id, "accepted")}>
                    {r.kind === "hi" ? (
                      <>
                        <Hand className="size-4" />
                        {t("ui.k98")}
                      </>
                    ) : (
                      <>
                        <Users className="size-4" />
                        {t("ui.k63")}
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    className="min-w-0"
                    onClick={() => act(r.id, "declined")}
                  >
                    {t("ui.k64")}
                  </Button>
                </div>
                <button
                  type="button"
                  className="hover:text-live inline-flex items-center gap-1 text-[0.68rem] text-muted-foreground"
                  onClick={() =>
                    block.mutate(r.sender_id, {
                      onSuccess: () => toast.success(t("meetings.k15")),
                    })
                  }
                >
                  <ShieldBan className="size-3" aria-hidden />
                  {t("ui.k99")}
                </button>
              </GlassCard>
            ))}
          </div>
        </Section>
      ) : null}

      {/* UPCOMING — confirmed meetings (including ones happening right now)
          and events the user is going to, in chronological order. */}
      <Section
        title={t("meetings.yourPlans")}
        hint={
          happeningNow.length + upcoming.length + upcomingEvents.length
            ? t("meetings.k17", {
                count: happeningNow.length + upcoming.length + upcomingEvents.length,
              })
            : undefined
        }
      >
        {happeningNow.length || upcoming.length || upcomingEvents.length ? (
          <div className="space-y-2">
            {happeningNow.map((c) => renderConnection(c, true))}
            {upcomingEvents.map((event, index) => (
              <AgendaEventCard key={event.id} event={event} myLocation={myLocation} featured={index === 0 && !happeningNow.length} />
            ))}
            {upcoming.map((c) => renderConnection(c, true))}
          </div>
        ) : !inbox.isLoading && !agenda.isLoading ? (
          <div className="night-panel rounded-3xl px-5 py-10 text-center">
            <Sparkles className="mx-auto mb-3 size-8 text-event-orange" aria-hidden />
            <h3 className="text-lg font-semibold">{t("meetings.emptyStory")}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t("meetings.emptyNearby")}</p>
            <div className="mt-5">
              <Button variant="gradient" size="lg" asChild>
                <Link to="/">
                  <MapIcon className="size-5" aria-hidden />
                  {t("ui.k100")}
                </Link>
              </Button>
            </div>
          </div>
        ) : null}
      </Section>

      {/* HISTORY — everything finished, cancelled or declined, collapsed. */}
      {history.length || pastEvents.length ? (
        <Section title={t("meetings.k20")}>
          <details className="glass rounded-3xl px-4 py-3">
            <summary className="cursor-pointer text-sm text-muted-foreground">
              {t("labels.historySummary", { count: history.length + pastEvents.length })}
            </summary>
            <div className="mt-3 space-y-2">
              {pastEvents.map((event) => (
                <AgendaEventCard key={event.id} event={event} myLocation={myLocation} />
              ))}
              {history.map((c) => renderConnection(c, false))}
            </div>
          </details>
        </Section>
      ) : null}
    </AppShell>
  );
}

function RequestHeader({ request }: { request: ConnectionRequest }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3">
      <Avatar peer={request.peer} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {request.peer?.display_name ?? t("meetings.k7")}
          {request.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {request.message ?? requestKindLabel[request.kind]}
        </p>
      </div>
    </div>
  );
}
