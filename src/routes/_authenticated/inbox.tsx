import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, Clock, Hand, ShieldBan, Users } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { InteractionActions } from "@/components/social/InteractionActions";
import { DemoBadge } from "@/components/dev/DemoBadge";

import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { parseMeetingLabel } from "@/config/meetingActivities";
import { formatMeetingTime } from "@/lib/interaction";
import {
  requestKindLabel,
  requestStatusLabel,
  useBlockUser,
  useInbox,
  useRealtimeInbox,
  useRespondRequest,
  type ConnectionRequest,
  type PeerProfile,
} from "@/lib/social";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({
    meta: [
      { title: "Связи — Live Social" },
      {
        name: "description",
        content:
          "Приветы, приглашения на активности и подтверждённые встречи Live Social в одном месте.",
      },
      { property: "og:title", content: "Связи — Live Social" },
      {
        property: "og:description",
        content: "Отвечайте на приветы и договаривайтесь о встрече в реальной жизни.",
      },
    ],
  }),
  component: InboxPage,
});

function Avatar({ peer }: { peer: PeerProfile | null }) {
  return (
    <span className="bg-live/15 text-live grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl text-xs font-semibold">
      {peer?.avatar ? (
        <img src={peer.avatar} alt="" className="size-full object-cover" />
      ) : (
        (peer?.display_name ?? "??").slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

function InboxPage() {
  const { user } = useAuth();
  useRealtimeInbox(user?.id);
  const inbox = useInbox(user?.id);
  const respond = useRespondRequest(user?.id);
  const block = useBlockUser(user?.id);

  const data = inbox.data;

  const act = (id: string, status: "accepted" | "declined" | "cancelled") =>
    respond.mutate(
      { id, status },
      {
        onSuccess: () =>
          toast.success(
            status === "accepted"
              ? "Связь создана — чат открыт"
              : status === "declined"
                ? "Запрос отклонён"
                : "Запрос отменён",
          ),
        onError: (error: Error) => toast.error(error.message),
      },
    );

  return (
    <AppShell title="Связи" subtitle="Приветы, приглашения и встречи">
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
                <div className="flex gap-3 text-[0.68rem] text-muted-foreground">
                  <Link to="/profile" className="hover:text-foreground">
                    Профиль
                  </Link>
                  <button
                    type="button"
                    className="hover:text-live inline-flex items-center gap-1"
                    onClick={() =>
                      block.mutate(r.sender_id, {
                        onSuccess: () => toast.success("Пользователь заблокирован"),
                      })
                    }
                  >
                    <ShieldBan className="size-3" aria-hidden /> Заблокировать
                  </button>
                </div>
              </GlassCard>
            ))}
          </div>
        ) : (
          <GlassCard>
            <p className="text-sm text-muted-foreground">
              Пока тихо. Отправьте «Привет» кому-нибудь с карты — и договоритесь о встрече.
            </p>
          </GlassCard>
        )}
      </Section>

      <Section title="Встречи и связи">
        {data?.connections.length ? (
          <div className="space-y-2">
            {data.connections
              .slice()
              .sort((a, b) => meetingRank(b) - meetingRank(a))
              .map((c) => {
                const meeting = parseMeetingLabel(c.meeting_label);
                const when = formatMeetingTime(c.meeting_at);
                const hasMeeting = c.meeting_status !== "none";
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
                          {hasMeeting
                            ? `${meeting.activity?.emoji ?? "📍"} ${meeting.title}${when ? ` · ${when}` : ""}`
                            : "Выберите активность для встречи"}
                        </p>
                      </div>
                      {hasMeeting ? (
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
                    <InteractionActions
                      peerId={c.user_a === user?.id ? c.user_b : c.user_a}
                      peerName={c.peer?.display_name}
                    />
                  </GlassCard>
                );
              })}
          </div>
        ) : (
          <GlassCard>
            <p className="text-sm text-muted-foreground">
              Взаимный привет открывает не чат, а выбор активности — Live Social доводит знакомство
              до встречи офлайн.
            </p>
          </GlassCard>
        )}
      </Section>

      {data?.outgoing.length ? (
        <Section title="Отправленные">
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

      {data?.history.length ? (
        <Section title="История приветов">
          <div className="space-y-2">
            {data.history.slice(0, 12).map((r) => (
              <GlassCard key={r.id} className="flex items-center gap-3">
                <Avatar peer={r.peer} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {r.peer?.display_name ?? "Пользователь"}
                    {r.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {requestKindLabel[r.kind]} · {requestStatusLabel[r.status]}
                  </p>
                </div>
              </GlassCard>
            ))}
          </div>
        </Section>
      ) : null}
    </AppShell>
  );
}

const meetingOrder: Record<string, number> = {
  proposed: 3,
  accepted: 4,
  none: 1,
  declined: 0,
  completed: 2,
};

function meetingRank(c: { meeting_status: string }) {
  return meetingOrder[c.meeting_status] ?? 0;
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
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[0.6rem]",
          request.kind === "hi" ? "bg-live/15 text-live" : "bg-social/15 text-social",
        )}
      >
        <Clock className="size-3" aria-hidden />
        {requestKindLabel[request.kind]}
      </span>
    </div>
  );
}
