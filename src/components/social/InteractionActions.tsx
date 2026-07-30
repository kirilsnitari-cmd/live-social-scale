/**
 * Renders the resolved relationship state: one primary action, one supporting
 * action and the meeting details. Every user card in the app uses this,
 * so the next best action is always the same everywhere.
 *
 * Share / Block / Report live outside this component and never replace the
 * primary CTA row.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  CalendarCheck,
  Check,
  Clock,
  Flag,
  Hand,
  MapPin,
  MessageCircle,
  Navigation,
  Repeat2,
  ShieldCheck,
  Star,
  User,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { InviteSheet } from "@/components/social/InviteSheet";
import { parseMeetingLabel } from "@/config/meetingActivities";
import { useAuth } from "@/hooks/useAuth";
import { formatMeetingTime, resolveInteraction, type ActionDescriptor } from "@/lib/interaction";
import {
  useBlockedIds,
  useConnectionWith,
  useMakePermanent,
  usePendingWith,
  useProposeMeeting,
  useRespondMeeting,
  useRespondRequest,
  useSendRequest,
  useUnblockUser,
} from "@/lib/social";
import { cn } from "@/lib/utils";

const icons: Partial<Record<ActionDescriptor["id"], LucideIcon>> = {
  say_hi: Hand,
  hi_back: Hand,
  join: Users,
  view_profile: User,
  propose_meeting: MapPin,
  coordinate: MessageCircle,
  navigate: Navigation,
  accept_meeting: Check,
  meet_again: Repeat2,
  make_permanent: Star,
  mark_completed: Check,
  open_meeting: CalendarCheck,
  unblock: ShieldCheck,
  report: Flag,
};

export function InteractionActions({
  peerId,
  liveStatusId,
  peerName,
  className,
  onNavigateAway,
  onViewProfile,
  onReport,
}: {
  /** Null for demo pins that have no real account behind them. */
  peerId: string | null | undefined;
  liveStatusId?: string | null;
  peerName?: string | null;
  className?: string;
  onNavigateAway?: () => void;
  onViewProfile?: () => void;
  onReport?: () => void;
}) {
  const navigate = useNavigate();
  const [inviteOpen, setInviteOpen] = useState(false);
  const { user } = useAuth();
  const connection = useConnectionWith(user?.id, peerId);
  const pending = usePendingWith(user?.id, peerId);
  const blocked = useBlockedIds(user?.id);

  const sendRequest = useSendRequest(user?.id);
  const respondRequest = useRespondRequest(user?.id);
  const proposeMeeting = useProposeMeeting(user?.id);
  const respondMeeting = useRespondMeeting(user?.id);
  const makePermanent = useMakePermanent(user?.id);
  const unblock = useUnblockUser(user?.id);

  const isSelf = Boolean(peerId) && peerId === user?.id;
  const isBlocked = Boolean(peerId && blocked.data?.includes(peerId));
  const isDemo = !peerId;

  const resolution = resolveInteraction({
    meId: user?.id,
    connection,
    pending,
    isBlocked,
  });

  useEffect(() => {
    if (isSelf) return;
    // Temporary developer instrumentation for the interaction state machine.
    console.log("[interaction]", {
      currentUserId: user?.id ?? null,
      targetUserId: peerId ?? null,
      demoPin: isDemo,
      resolvedState: resolution.state,
      primaryCta: resolution.primary.label,
      secondaryCta: resolution.secondary?.label ?? null,
    });
  }, [
    isSelf,
    isDemo,
    peerId,
    user?.id,
    resolution.state,
    resolution.primary.label,
    resolution.secondary?.label,
  ]);

  if (isSelf) return null;

  const busy =
    sendRequest.isPending ||
    respondRequest.isPending ||
    proposeMeeting.isPending ||
    respondMeeting.isPending ||
    makePermanent.isPending ||
    unblock.isPending;

  const meetingTime = formatMeetingTime(resolution.meeting?.at);
  const fail = (error: Error) => toast.error(error.message);

  const openCoordination = () => {
    if (!connection) return;
    if (!resolution.coordinationOpen) {
      toast.info("Координация появится вместе со встречей", {
        description: "Live Social ведёт к встрече офлайн — постоянной переписки здесь нет.",
      });
      return;
    }
    onNavigateAway?.();
    void navigate({ to: "/coordinate/$connectionId", params: { connectionId: connection.id } });
  };

  const openMeeting = () => {
    if (!connection) return;
    onNavigateAway?.();
    void navigate({ to: "/meeting/$connectionId", params: { connectionId: connection.id } });
  };

  const run = (id: ActionDescriptor["id"]) => {
    if (isDemo) {
      toast.info("Это демонстрационный пин", {
        description: "Выйдите в эфир — и рядом появятся реальные люди.",
      });
      return;
    }
    if (!peerId) return;

    switch (id) {
      case "say_hi":
      case "join":
        sendRequest.mutate(
          { recipient: peerId, kind: id === "say_hi" ? "hi" : "join", liveStatusId },
          {
            onSuccess: (result) =>
              toast.success(
                result?.status === "accepted"
                  ? "Взаимно! Предложите встречу"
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
                  ? "Взаимно! Предложите встречу"
                  : status === "declined"
                    ? "Запрос отклонён"
                    : "Запрос отменён",
              ),
            onError: fail,
          },
        );
        return;
      }
      case "view_profile":
        if (onViewProfile) {
          onViewProfile();
          return;
        }
        onNavigateAway?.();
        void navigate({ to: "/meetings" });
        return;
      case "propose_meeting":
      case "meet_again":
        if (!connection) return;
        setInviteOpen(true);
        return;
      case "coordinate":
        openCoordination();
        return;
      case "open_meeting":
        openMeeting();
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
        const query = m.lat != null && m.lng != null ? `${m.lat},${m.lng}` : (m.label ?? "");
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
      case "unblock":
        unblock.mutate(peerId, {
          onSuccess: () => toast.success("Пользователь разблокирован"),
          onError: fail,
        });
        return;
      case "report":
        onReport?.();
        return;
    }
  };

  const render = (action: ActionDescriptor) => {
    const Icon = icons[action.id];
    return (
      <Button
        key={action.id}
        variant={action.tone === "ghost" ? "outline" : action.tone}
        className="w-full"
        disabled={busy || action.disabled}
        onClick={() => run(action.id)}
      >
        {Icon ? <Icon className="size-4" aria-hidden /> : null}
        {action.label}
      </Button>
    );
  };

  const row = [resolution.primary, resolution.secondary].filter(Boolean) as ActionDescriptor[];

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.68rem] text-muted-foreground">{resolution.status}</p>
        <span className="glass rounded-full px-2 py-0.5 font-mono text-[0.55rem] tracking-wide text-muted-foreground uppercase">
          DEBUG STATE: {resolution.state}
        </span>
      </div>

      {resolution.meeting?.label ? (
        <div className="glass flex items-start gap-2 rounded-2xl px-3 py-2.5 text-xs">
          <span className="text-base leading-none" aria-hidden>
            {parseMeetingLabel(resolution.meeting.label).activity?.emoji ?? "📍"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              {parseMeetingLabel(resolution.meeting.label).title}
              {parseMeetingLabel(resolution.meeting.label).place
                ? ` · ${parseMeetingLabel(resolution.meeting.label).place}`
                : ""}
            </span>
            {meetingTime ? (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Clock className="size-3" aria-hidden />
                {meetingTime}
              </span>
            ) : null}
          </span>
        </div>
      ) : null}

      <div className={cn("grid gap-2", row.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
        {row.map(render)}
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

      {connection ? (
        <InviteSheet
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          peerName={peerName ?? "собеседник"}
          busy={proposeMeeting.isPending}
          onSubmit={({ label, at }) => {
            proposeMeeting.mutate(
              { connectionId: connection.id, label, at },
              {
                onSuccess: () => {
                  setInviteOpen(false);
                  toast.success("Приглашение отправлено");
                },
                onError: fail,
              },
            );
          }}
        />
      ) : null}
    </div>
  );
}
