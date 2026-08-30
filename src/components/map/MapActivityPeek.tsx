/**
 * Map social activity peek.
 *
 * When somebody says Hi from a Live intent or proposes a meeting while the
 * recipient is looking at the map, the bell is the wrong primary surface: the
 * interaction belongs to the map they are already using. This is that surface —
 * a compact, bottom-anchored card above the bottom navigation, never a modal
 * and never a full sheet.
 *
 * It owns NO state of its own. Every item comes from the existing inbox query
 * (`useInbox` + `useRealtimeInbox`), which is the same "Requires Action" source
 * the Meetings screen and the bottom-nav indicator read, and every action is an
 * existing mutation. So a meeting proposal cannot vanish because an animation
 * ended: it disappears only when it leaves Requires Action, and collapsing the
 * card just hides it behind a small pill.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock, Check, ChevronUp, Handshake, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { formatMeetingTime } from "@/lib/interaction";
import { useInbox, useRealtimeInbox, useRespondMeeting } from "@/lib/social";
import { cn } from "@/lib/utils";

type PeekItem =
  | { kind: "hi"; id: string; name: string; avatar: string | null; message: string | null }
  | {
      kind: "meeting";
      id: string;
      connectionId: string;
      name: string;
      avatar: string | null;
      when: string | null;
    };

function Avatar({ src, name }: { src: string | null; name: string }) {
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className="size-9 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span className="bg-social/15 text-social grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function MapActivityPeek() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const inbox = useInbox(user?.id);
  useRealtimeInbox(user?.id);
  const respondMeeting = useRespondMeeting(user?.id);

  // Collapsed and dismissed are presentation-only; the underlying item stays in
  // Requires Action until it is actually resolved.
  const [collapsed, setCollapsed] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);

  const items = useMemo<PeekItem[]>(() => {
    const data = inbox.data;
    if (!data || !user) return [];

    // Meetings need an answer, so they always outrank a Hi.
    const meetings: PeekItem[] = data.connections
      .filter(
        (c) =>
          (c.meeting_status === "proposed" && c.meeting_proposed_by !== user.id) ||
          (c.proposal_by != null && c.proposal_by !== user.id),
      )
      .map((c) => ({
        kind: "meeting" as const,
        id: `meeting:${c.id}`,
        connectionId: c.id,
        name: c.peer?.display_name ?? t("mapPeek.someone"),
        avatar: c.peer?.avatar ?? null,
        when: formatMeetingTime(c.proposal_at ?? c.meeting_at),
      }));

    const his: PeekItem[] = data.incoming.map((r) => ({
      kind: "hi" as const,
      id: `hi:${r.id}`,
      name: r.peer?.display_name ?? t("mapPeek.someone"),
      avatar: r.peer?.avatar ?? null,
      message: r.message,
    }));

    return [...meetings, ...his];
  }, [inbox.data, t, user]);

  // One card per underlying activity, newest actionable first — never a stack.
  const visible = items.filter((item) => !dismissed.includes(item.id));
  const item = visible[0];
  if (!item) return null;

  const pending = visible.length;

  if (collapsed) {
    return (
      <div className="pointer-events-none absolute inset-x-3 bottom-24 z-30 flex justify-start">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="glass pointer-events-auto flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold shadow-sm"
        >
          <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
          {t("mapPeek.pill", { count: pending })}
          <ChevronUp className="size-3.5 text-muted-foreground" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-24 z-30">
      <div className="glass pointer-events-auto flex items-center gap-3 rounded-3xl px-3 py-2.5 shadow-sm">
        <Avatar src={item.avatar} name={item.name} />

        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
            {item.kind === "meeting" ? (
              <CalendarClock className="text-live size-3.5 shrink-0" aria-hidden />
            ) : (
              <Handshake className="text-social size-3.5 shrink-0" aria-hidden />
            )}
            <span className="truncate">
              {item.kind === "meeting"
                ? t("mapPeek.wantsToMeet", { name: item.name })
                : t("mapPeek.saysHi", { name: item.name })}
            </span>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {item.kind === "meeting"
              ? (item.when ?? t("mapPeek.meetingNoTime"))
              : (item.message ?? t("mapPeek.nearbyNow"))}
          </p>
        </div>

        <div className={cn("flex shrink-0 items-center gap-1.5")}>
          {item.kind === "meeting" ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-xs"
                onClick={() =>
                  void navigate({
                    to: "/meeting/$connectionId",
                    params: { connectionId: item.connectionId },
                  })
                }
              >
                {t("mapPeek.view")}
              </Button>
              <Button
                size="sm"
                variant="live"
                className="h-8 px-2.5 text-xs"
                disabled={respondMeeting.isPending}
                onClick={() =>
                  respondMeeting.mutate({ connectionId: item.connectionId, status: "accepted" })
                }
              >
                <Check className="size-3.5" aria-hidden />
                {t("mapPeek.accept")}
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                variant="social"
                className="h-8 px-2.5 text-xs"
                onClick={() => void navigate({ to: "/meetings" })}
              >
                {t("mapPeek.open")}
              </Button>
              <button
                type="button"
                aria-label={t("mapPeek.dismiss")}
                onClick={() => setDismissed((ids) => [...ids, item.id])}
                className="grid size-8 place-items-center rounded-full"
              >
                <X className="size-4 text-muted-foreground" aria-hidden />
              </button>
            </>
          )}
          {item.kind === "meeting" ? (
            <button
              type="button"
              aria-label={t("mapPeek.collapse")}
              onClick={() => setCollapsed(true)}
              className="grid size-8 place-items-center rounded-full"
            >
              <X className="size-4 text-muted-foreground" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
