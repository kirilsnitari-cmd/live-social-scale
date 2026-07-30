/**
 * Renders the resolved relationship state: one primary action, supporting
 * actions and the meeting details. Every user card in the app uses this,
 * so the next best action is always the same everywhere.
 */
import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  Hand,
  MapPin,
  MessageCircle,
  Navigation,
  Repeat2,
  Star,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { formatMeetingTime, resolveInteraction, type ActionDescriptor } from "@/lib/interaction";
import {
  useConnectionWith,
  useMakePermanent,
  usePendingWith,
  useProposeMeeting,
  useRespondMeeting,
  useRespondRequest,
  useSendRequest,
} from "@/lib/social";
import { cn } from "@/lib/utils";

const icons: Partial<Record<ActionDescriptor["id"], LucideIcon>> = {
  say_hi: Hand,
  hi_back: Hand,
  join: Users,
  propose_meeting: MapPin,
  message: MessageCircle,
  navigate: Navigation,
  accept_meeting: Check,
  decline_meeting: X,
  decline_request: X,
  meet_again: Repeat2,
  make_permanent: Star,
  mark_completed: Check,
};

export function InteractionActions({
  peerId,
  liveStatusId,
  className,
  onNavigateAway,
}: {
  peerId: string | null | undefined;
  liveStatusId?: string | null;
  className?: string;
  onNavigateAway?: () => void;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const connection = useConnectionWith(user?.id, peerId);
  const pending = usePendingWith(user?.id, peerId);

  const sendRequest = useSendRequest(user?.id);
  const respondRequest = useRespondRequest(user?.id);
  const proposeMeeting = useProposeMeeting(user?.id);
  const respondMeeting = useRespondMeeting(user?.id);
  const makePermanent = useMakePermanent(user?.id);

  const busy =
    sendRequest.isPending ||
    respondRequest.isPending ||
    proposeMeeting.isPending ||
    respondMeeting.isPending ||
    makePermanent.isPending;

  if (!peerId || peerId === user?.id) return null;

  const resolution = resolveInteraction({ meId: user?.id, connection, pending });
  const meetingTime = formatMeetingTime(resolution.meeting?.at);
  const fail = (error: Error) => toast.error(error.message);

  const openChat = () => {
    if (!connection) return;
    onNavigateAway?.();
    void navigate({ to: "/chat/$connectionId", params: { connectionId: connection.id } });
  };

  const proposeFlow = () => {
    if (!connection) return;
    const label = window.prompt("Где встречаемся? Например: «Кофейня Nero, Anexartisias»");
    if (!label?.trim()) return;
    const when = window.prompt("Когда? Например: 2026-07-31 19:00 (можно пропустить)");
    const parsed = when?.trim() ? new Date(when.replace(" ", "T")) : null;
    proposeMeeting.mutate(
      {
        connectionId: connection.id,
        label,
        at: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null,
      },
      { onSuccess: () => toast.success("Предложение встречи отправлено"), onError: fail },
    );
  };

  const run = (id: ActionDescriptor["id"]) => {
    switch (id) {
      case "say_hi":
      case "join":
        sendRequest.mutate(
          { recipient: peerId, kind: id === "say_hi" ? "hi" : "join", liveStatusId },
          {
            onSuccess: (result) =>
              toast.success(
                result?.status === "accepted"
                  ? "Взаимно! Чат открыт"
                  : id === "say_hi"
                    ? "Привет отправлен"
                    : "Запрос отправлен",
              ),
            onError: fail,
          },
        );
        return;
      case "hi_back":
      case "decline_request":
      case "cancel_request": {
        if (!pending) return;
        const status =
          id === "hi_back" ? "accepted" : id === "decline_request" ? "declined" : "cancelled";
        respondRequest.mutate(
          { id: pending.id, status },
          {
            onSuccess: () =>
              toast.success(
                status === "accepted"
                  ? "Связь создана — чат открыт"
                  : status === "declined"
                    ? "Запрос отклонён"
                    : "Запрос отменён",
              ),
            onError: fail,
          },
        );
        return;
      }
      case "propose_meeting":
      case "meet_again":
        proposeFlow();
        return;
      case "message":
        openChat();
        return;
      case "accept_meeting":
      case "decline_meeting":
      case "cancel_meeting":
      case "mark_completed": {
        if (!connection) return;
        const status =
          id === "accept_meeting"
            ? "accepted"
            : id === "decline_meeting"
              ? "declined"
              : id === "cancel_meeting"
                ? "none"
                : "completed";
        respondMeeting.mutate(
          { connectionId: connection.id, status },
          {
            onSuccess: () =>
              toast.success(
                status === "accepted"
                  ? "Встреча подтверждена"
                  : status === "completed"
                    ? "Отметили встречу — можно закрепить связь"
                    : status === "declined"
                      ? "Встреча отклонена"
                      : "Предложение отозвано",
              ),
            onError: fail,
          },
        );
        return;
      }
      case "navigate": {
        const m = resolution.meeting;
        if (!m) return;
        const query =
          m.lat != null && m.lng != null ? `${m.lat},${m.lng}` : (m.label ?? "");
        window.open(
          `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`,
          "_blank",
          "noopener,noreferrer",
        );
        return;
      }
      case "make_permanent":
        if (!connection) return;
        makePermanent.mutate(connection.id, {
          onSuccess: () => toast.success("Связь сохранена в постоянных"),
          onError: fail,
        });
        return;
    }
  };

  const render = (action: ActionDescriptor, variant: "primary" | "secondary") => {
    const Icon = icons[action.id];
    const disabled = busy || (action.id === "cancel_request" && variant === "primary");
    return (
      <Button
        key={`${variant}-${action.id}`}
        variant={action.tone === "ghost" ? "outline" : action.tone}
        className="w-full"
        disabled={disabled}
        onClick={() => run(action.id)}
      >
        {Icon ? <Icon className="size-4" aria-hidden /> : null}
        {action.label}
      </Button>
    );
  };

  const row = [resolution.primary, ...resolution.secondary].filter(Boolean) as ActionDescriptor[];

  return (
    <div className={cn("space-y-2", className)}>
      <p className="text-[0.68rem] text-muted-foreground">{resolution.status}</p>

      {resolution.meeting?.label ? (
        <div className="glass flex items-start gap-2 rounded-2xl px-3 py-2.5 text-xs">
          <MapPin className="text-social mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="block truncate font-medium">{resolution.meeting.label}</span>
            {meetingTime ? (
              <span className="text-muted-foreground">{meetingTime}</span>
            ) : null}
          </span>
        </div>
      ) : null}

      <div className={cn("grid gap-2", row.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
        {row.map((a) => render(a, a === resolution.primary ? "primary" : "secondary"))}
      </div>

      {resolution.tertiary.length ? (
        <div className="flex flex-wrap gap-3 text-[0.68rem] text-muted-foreground">
          {resolution.tertiary.map((a) => (
            <button
              key={`tertiary-${a.id}`}
              type="button"
              disabled={busy}
              onClick={() => run(a.id)}
              className="hover:text-foreground transition-colors duration-300 disabled:opacity-40"
            >
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
