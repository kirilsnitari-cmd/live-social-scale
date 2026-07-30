import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarCheck, MapPin, Send, ShieldBan, Flag } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { InteractionActions } from "@/components/social/InteractionActions";
import { DemoBadge } from "@/components/dev/DemoBadge";

import { GlassCard } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import {
  useBlockUser,
  useChat,
  useInbox,
  useReportUser,
  useShareMeetingPoint,
} from "@/lib/social";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/chat/$connectionId")({
  head: () => ({
    meta: [
      { title: "Чат — Live Social" },
      {
        name: "description",
        content: "Личный чат Live Social, который открывается только после взаимного согласия.",
      },
      { property: "og:title", content: "Чат — Live Social" },
      {
        property: "og:description",
        content: "Обменивайтесь сообщениями и договаривайтесь о месте встречи.",
      },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  const { connectionId } = Route.useParams();
  const { user } = useAuth();
  const inbox = useInbox(user?.id);
  const connection = inbox.data?.connections.find((c) => c.id === connectionId) ?? null;
  const { messages, send } = useChat(connectionId);
  const block = useBlockUser(user?.id);
  const report = useReportUser(user?.id);
  const shareMeeting = useShareMeetingPoint(user?.id);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.data?.length]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !user) return;
    setDraft("");
    send.mutate(
      { body, senderId: user.id },
      { onError: (error: Error) => toast.error(error.message) },
    );
  };

  const shareSpot = () => {
    const label = window.prompt("Где встречаемся? Например: «Кофейня Nero, Anexartisias»");
    if (!label?.trim() || !connection) return;
    shareMeeting.mutate(
      { connectionId: connection.id, label },
      {
        onSuccess: () => toast.success("Точка встречи отправлена"),
        onError: (error: Error) => toast.error(error.message),
      },
    );
  };

  // Chat is a logistics tool, not the product: it stays locked until an
  // activity invitation exists between the two users.
  if (connection && connection.meeting_status === "none") {
    return (
      <div className="mx-auto w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <GlassCard className="space-y-3 text-center">
          <p className="text-sm font-semibold">Чат пока закрыт</p>
          <p className="text-sm text-muted-foreground">
            Live Social помогает встретиться в реальной жизни. Выберите активность — чат откроется
            вместе с приглашением, чтобы согласовать детали.
          </p>
          <Link to="/inbox">
            <Button variant="live" className="w-full">
              <CalendarCheck className="size-4" aria-hidden /> Выбрать активность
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
            to="/inbox"
            aria-label="Назад"
            className="grid size-9 shrink-0 place-items-center rounded-2xl text-muted-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Link>
          <span className="bg-live/15 text-live grid size-10 shrink-0 place-items-center overflow-hidden rounded-2xl text-xs font-semibold">
            {connection?.peer?.avatar ? (
              <img src={connection.peer.avatar} alt="" className="size-full object-cover" />
            ) : (
              (connection?.peer?.display_name ?? "??").slice(0, 2).toUpperCase()
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {connection?.peer?.display_name ?? "Пользователь"}
              {connection?.peer?.is_demo ? <DemoBadge className="ml-1.5" /> : null}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {connection?.meeting_label
                ? `Встреча: ${connection.meeting_label}`
                : "Логистика встречи"}
            </p>
          </div>
          <button
            type="button"
            aria-label="Пожаловаться"
            className="hover:text-live grid size-9 place-items-center rounded-2xl text-muted-foreground"
            onClick={() => {
              const peerId = connection?.peer?.id;
              if (!peerId) return;
              const reason = window.prompt("Что произошло? Опишите коротко");
              if (!reason?.trim()) return;
              report.mutate(
                { peerId, reason },
                { onSuccess: () => toast.success("Жалоба отправлена") },
              );
            }}
          >
            <Flag className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Заблокировать"
            className="hover:text-live grid size-9 place-items-center rounded-2xl text-muted-foreground"
            onClick={() => {
              const peerId = connection?.peer?.id;
              if (!peerId) return;
              block.mutate(peerId, {
                onSuccess: () => toast.success("Пользователь заблокирован"),
              });
            }}
          >
            <ShieldBan className="size-4" aria-hidden />
          </button>
        </div>
        {connection?.peer?.id ? (
          <div className="mx-auto max-w-lg px-4 pb-3">
            <InteractionActions
              peerId={connection.peer.id}
              peerName={connection.peer.display_name}
            />
          </div>
        ) : null}
      </header>


      <main className="flex-1 space-y-2 overflow-y-auto px-4 pb-4">
        {messages.data?.length ? (
          messages.data.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div
                key={m.id}
                className={cn("flex", mine ? "justify-end" : "justify-start")}
              >
                <p
                  className={cn(
                    "max-w-[78%] rounded-3xl px-4 py-2.5 text-sm",
                    mine
                      ? "bg-gradient-live text-live-foreground"
                      : "glass text-foreground",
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
              Короткие сообщения только для логистики встречи. Точные координаты скрыты — место
              появится, только если вы отправите его сами.
            </p>
          </GlassCard>
        )}
        <div ref={bottomRef} />
      </main>

      <form
        onSubmit={submit}
        className="sticky bottom-0 flex items-center gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          aria-label="Отправить место встречи"
          onClick={shareSpot}
          className="glass grid size-11 shrink-0 place-items-center rounded-2xl"
        >
          <MapPin className="size-4 text-social" aria-hidden />
        </button>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={2000}
          placeholder="Сообщение"
          className="glass h-11 min-w-0 flex-1 rounded-2xl px-4 text-sm outline-none placeholder:text-muted-foreground"
        />
        <Button type="submit" variant="live" className="size-11 shrink-0 rounded-2xl p-0">
          <Send className="size-4" aria-hidden />
        </Button>
      </form>
    </div>
  );
}
