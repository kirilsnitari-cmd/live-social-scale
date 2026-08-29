import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarCheck, Clock, MapPin, MessageCircle, Navigation } from "lucide-react";

import { AddToCalendar } from "@/components/social/AddToCalendar";
import { InteractionActions } from "@/components/social/InteractionActions";
import { meetingCalendarUrl } from "@/lib/calendar";
import { DemoBadge } from "@/components/dev/DemoBadge";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { parseMeetingLabel } from "@/config/meetingActivities";
import { useAuth } from "@/hooks/useAuth";
import { formatMeetingTime } from "@/lib/interaction";
import { useInbox } from "@/lib/social";
import { useI18n, type TranslateFn, translate, getLocale } from "@/i18n";

export const Route = createFileRoute("/_authenticated/meeting/$connectionId")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "meetingConnectionid.k1") },
      {
        name: "description",
        content: translate(getLocale(), "meetingConnectionid.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "meetingConnectionid.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "meetingConnectionid.k3"),
      },
    ],
  }),
  component: MeetingPage,
});

const statusLabel = (t: TranslateFn): Record<string, string> => ({
  none: t("meetingConnectionid.k4"),
  proposed: t("interactionActions.k17"),
  accepted: t("interactionActions.k10"),
  declined: t("meetingConnectionid.k7"),
  completed: t("meetingConnectionid.k8"),
});

function MeetingPage() {
  const { t } = useI18n();
  const { connectionId } = Route.useParams();
  const { user } = useAuth();
  const inbox = useInbox(user?.id);
  const connection = inbox.data?.connections.find((c) => c.id === connectionId) ?? null;
  const meeting = parseMeetingLabel(connection?.meeting_label);
  const when = formatMeetingTime(connection?.meeting_at);
  const peerId = connection
    ? connection.user_a === user?.id
      ? connection.user_b
      : connection.user_a
    : null;
  const hasExactPoint = connection?.meeting_lat != null && connection?.meeting_lng != null;
  const coordinationOpen = connection
    ? connection.meeting_status === "proposed" || connection.meeting_status === "accepted"
    : false;

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-24">
      <header className="glass mb-4 flex items-center gap-3 rounded-3xl px-3 py-3">
        <Link
          to="/meetings"
          aria-label={t("eventDetails.k1")}
          className="grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">
            {connection?.peer?.display_name ?? t("meetingConnectionid.k10")}
            {connection?.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
          </h1>
          <p className="truncate text-xs text-muted-foreground">
            {statusLabel(t)[connection?.meeting_status ?? "none"]}
          </p>
        </div>
      </header>

      <Section title={t("meetingConnectionid.k10")}>
        <GlassCard className="space-y-3">
          <div className="flex items-center gap-3">
            <span
              className="bg-live/15 grid size-12 place-items-center rounded-2xl text-2xl"
              aria-hidden
            >
              {meeting.activity?.emoji ?? "📍"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold">{meeting.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {meeting.place ?? t("meetingConnectionid.k11")}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <span className="glass inline-flex items-center gap-2 rounded-2xl px-3 py-2">
              <Clock className="text-social size-3.5" aria-hidden />
              {when ?? t("coordinateConnectionid.k5")}
            </span>
            <span className="glass inline-flex items-center gap-2 rounded-2xl px-3 py-2">
              <CalendarCheck className="text-live size-3.5" aria-hidden />
              {t("sys.meetingsCount", { count: connection?.meetings_completed ?? 0 })}
            </span>
          </div>

          {/* Directions is offered only with an exact agreed point: a text place
              can resolve to a same-named venue in another district. */}
          {connection?.meeting_status === "accepted" ? (
            hasExactPoint ? (
              <Button
                variant="live"
                className="w-full"
                onClick={() => {
                  const query = `${connection.meeting_lat},${connection.meeting_lng}`;
                  window.open(
                    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`,
                    "_blank",
                    "noopener,noreferrer",
                  );
                }}
              >
                <Navigation className="size-4" aria-hidden />
                {t("ui.k48")}
              </Button>
            ) : (
              <p className="text-[0.68rem] text-muted-foreground">
                {t("interactionActions.k19")}
              </p>
            )
          ) : null}

          {/* Only confirmed meetings can go to a calendar — a proposal is not a plan.
              The exported entry carries the agreed place, never live coordinates. */}
          {connection?.meeting_status === "accepted" && connection.meeting_at ? (
            <AddToCalendar
              uid={connection.id}
              className="w-full"
              payload={{
                title: `${meeting.activity?.emoji ?? "📍"} ${meeting.title}${
                  connection.peer?.display_name ? ` · ${connection.peer.display_name}` : ""
                }`,
                start: connection.meeting_at,
                location: meeting.place ?? null,
                url: meetingCalendarUrl(connection.id),
              }}
            />
          ) : null}

          {coordinationOpen && connection ? (
            <Link
              to="/coordinate/$connectionId"
              params={{ connectionId: connection.id }}
              className="glass flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-xs text-muted-foreground"
            >
              <MessageCircle className="size-3.5" aria-hidden />
              {t("ui.k49")}
            </Link>
          ) : (
            <p className="flex items-center gap-2 text-[0.68rem] text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden />
              {t("ui.k50")}
            </p>
          )}
        </GlassCard>
      </Section>

      <Section title={t("eventDetails.k14")}>
        <GlassCard>
          <InteractionActions peerId={peerId} peerName={connection?.peer?.display_name} />
        </GlassCard>
      </Section>
    </div>
  );
}
