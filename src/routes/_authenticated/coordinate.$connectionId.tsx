/**
 * Meeting Coordination — a temporary logistics panel, not a chat.
 *
 * It exists only while a meeting is proposed or confirmed and disappears as
 * soon as the meeting ends or is cancelled. There is no history, no
 * conversation list and no unread state: only quick signals and, if really
 * needed, one short note.
 */
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarCheck, Clock, Send, X } from "lucide-react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/dev/DemoBadge";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { coordinationSignals } from "@/config/coordinationSignals";
import { parseMeetingLabel } from "@/config/meetingActivities";
import { useAuth } from "@/hooks/useAuth";
import { formatMeetingTime } from "@/lib/interaction";
import { useChat, useInbox, useRespondMeeting } from "@/lib/social";
import { cn } from "@/lib/utils";
import { useI18n, translate, getLocale } from "@/i18n";

export const Route = createFileRoute("/_authenticated/coordinate/$connectionId")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "coordinateConnectionid.k1") },
      {
        name: "description",
        content:
          translate(getLocale(), "coordinateConnectionid.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "coordinateConnectionid.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "coordinateConnectionid.k3"),
      },
    ],
  }),
  component: CoordinationPage,
});

/** Only signals from the current meeting window are shown — nothing is archived. */
const WINDOW_MS = 12 * 60 * 60 * 1000;

function CoordinationPage() {
  const { t } = useI18n();
  const { connectionId } = Route.useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const inbox = useInbox(user?.id);
  const connection = inbox.data?.connections.find((c) => c.id === connectionId) ?? null;
  const { messages, send } = useChat(connectionId);
  const respondMeeting = useRespondMeeting(user?.id);
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const active =
    connection?.meeting_status === "proposed" || connection?.meeting_status === "accepted";
  const meeting = parseMeetingLabel(connection?.meeting_label);
  const when = formatMeetingTime(connection?.meeting_at);

  const items = (messages.data ?? []).filter(
    (m) => Date.now() - new Date(m.created_at).getTime() < WINDOW_MS,
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [items.length]);

  const push = (body: string) => {
    if (!user) return;
    send.mutate({ body, senderId: user.id }, { onError: (e: Error) => toast.error(e.message) });
  };

  if (connection && !active) {
    return (
      <div className="mx-auto w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <GlassCard className="space-y-3 text-center">
          <p className="text-sm font-semibold">{t("coordinateConnectionid.k8")}</p>
          <p className="text-sm text-muted-foreground">
            Координация существует только во время активной встречи и исчезает после неё. Постоянной
            переписки в Live Social нет.
          </p>
          <Link to="/meetings">
            <Button variant="live" className="w-full">
              <CalendarCheck className="size-4" aria-hidden /> К встречам
            </Button>
          </Link>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex h-[100dvh] w-full max-w-lg flex-col">
      <header className="sticky top-0 z-40 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="glass flex items-center gap-3 rounded-3xl px-3 py-3">
          <Link
            to="/meeting/$connectionId"
            params={{ connectionId }}
            aria-label={t("coordinateConnectionid.k4")}
            className="grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Link>
          <span className="bg-live/15 grid size-10 shrink-0 place-items-center rounded-2xl text-lg">
            {meeting.activity?.emoji ?? "📍"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {meeting.title}
              {connection?.peer?.display_name ? ` · ${connection.peer.display_name}` : ""}
              {connection?.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
            </p>
            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
              <Clock className="size-3" aria-hidden />
              {when ?? t("coordinateConnectionid.k5")} · панель исчезнет после встречи
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-2 overflow-y-auto px-4 pb-4">
        {items.length ? (
          items.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <p
                  className={cn(
                    "max-w-[78%] rounded-2xl px-3.5 py-2 text-sm",
                    mine ? "bg-gradient-live text-live-foreground" : "glass text-foreground",
                  )}
                >
                  {m.body}
                </p>
              </div>
            );
          })
        ) : (
          <GlassCard>
            <p className="text-sm text-muted-foreground">
              Это не переписка, а короткая координация встречи. Отправьте сигнал одним касанием —
              всё исчезнет, когда встреча закончится.
            </p>
          </GlassCard>
        )}
        <div ref={bottomRef} />
      </main>

      <footer className="sticky bottom-0 space-y-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-2 gap-2">
          {coordinationSignals.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={send.isPending}
              onClick={() => push(s.body)}
              className="glass rounded-2xl px-3 py-2.5 text-left text-xs font-medium disabled:opacity-40"
            >
              <span className="mr-1.5" aria-hidden>
                {s.emoji}
              </span>
              {s.label}
            </button>
          ))}
        </div>

        {noteOpen ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body = note.trim();
              if (!body) return;
              setNote("");
              setNoteOpen(false);
              push(body);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={140}
              autoFocus
              placeholder={t("coordinateConnectionid.k6")}
              className="glass h-11 min-w-0 flex-1 rounded-2xl px-4 text-sm outline-none placeholder:text-muted-foreground"
            />
            <Button type="submit" variant="live" className="size-11 shrink-0 rounded-2xl p-0">
              <Send className="size-4" aria-hidden />
            </Button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="w-full text-center text-[0.68rem] text-muted-foreground transition-colors duration-300 hover:text-foreground"
          >
            Нужна уточняющая заметка (до 140 символов)
          </button>
        )}

        <Button
          variant="outline"
          className="w-full"
          disabled={respondMeeting.isPending}
          onClick={() => {
            if (!connection) return;
            respondMeeting.mutate(
              { connectionId: connection.id, status: "none" },
              {
                onSuccess: () => {
                  toast.success(t("coordinateConnectionid.k7"));
                  void navigate({ to: "/meetings" });
                },
                onError: (e: Error) => toast.error(e.message),
              },
            );
          }}
        >
          <X className="size-4" aria-hidden /> Отменить встречу
        </Button>
      </footer>
    </div>
  );
}
