/**
 * Session-level social activity peek.
 *
 * When somebody says Hi from a Live intent or proposes/changes a meeting while
 * the recipient is using the app, the bell is the wrong primary surface: the
 * interaction belongs to the screen they are already on. This is that surface —
 * a compact, bottom-anchored card above the bottom navigation, never a modal
 * and never a full sheet, mounted ONCE for the whole session.
 *
 * It owns NO state of its own. Every item comes from the existing inbox query
 * (`useInbox` + `useRealtimeInbox`), which is the same "Requires Action" source
 * the Meetings screen and the bottom-nav indicator read, and every action is an
 * existing mutation. So a meeting proposal cannot vanish because an animation
 * ended: it disappears only when it leaves Requires Action, and collapsing the
 * card just hides it behind a small pill.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CalendarClock, CalendarPlus, Check, ChevronUp, Handshake, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { formatMeetingTime } from "@/lib/interaction";
import { setSocialActivityActive } from "@/lib/bottom-overlay";
import { useInbox, useRealtimeInbox, useRespondMeeting } from "@/lib/social";
import { useMarkNotificationsRead, useNotifications } from "@/lib/notifications";
import { useNotificationEntities } from "@/lib/notification-display";
import { reminderSlot } from "@/lib/notification-triage";
import { cn } from "@/lib/utils";

type PeekItem =
  | {
      /**
       * Transient informational activity (new community event, current event
       * reminder). Unlike an action it is NOT persistent: it only appears for
       * activity that arrived during this session.
       */
      kind: "update";
      id: string;
      notificationId: string;
      eventId: string | null;
      title: string;
      detail: string;
      reminder: boolean;
    }
  | { kind: "hi"; id: string; name: string; avatar: string | null; message: string | null }
  | {
      kind: "meeting";
      id: string;
      connectionId: string;
      name: string;
      avatar: string | null;
      when: string | null;
      change: boolean;
    };

/** Surfaces where the same action already IS the primary UI. */
function isSuppressedPath(pathname: string) {
  return (
    pathname === "/meetings" ||
    pathname.startsWith("/meeting/") ||
    pathname.startsWith("/coordinate/") ||
    pathname === "/notifications" ||
    pathname === "/onboarding" ||
    pathname === "/auth" ||
    pathname === "/welcome"
  );
}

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

/** Only activity that arrived while the app was open may interrupt. */
const SESSION_START = Date.now();
const FRESHNESS_MS = 5 * 60 * 1000;

export function SocialActivityPeek() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const inbox = useInbox(user?.id);
  useRealtimeInbox(user?.id);
  const respondMeeting = useRespondMeeting(user?.id);
  const notifications = useNotifications(user?.id);
  const notificationItems = useMemo(() => notifications.data ?? [], [notifications.data]);
  const entities = useNotificationEntities(notificationItems);
  const markRead = useMarkNotificationsRead(user?.id);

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
        // A change against an already confirmed meeting is its own message.
        change: c.proposal_by != null && c.proposal_by !== user.id,
      }));

    // Only an actual `hi` request is a Hi — a community `join` request is not.
    const his: PeekItem[] = data.incoming
      .filter((r) => r.kind === "hi")
      .map((r) => ({
        kind: "hi" as const,
        id: `hi:${r.id}`,
        name: r.peer?.display_name ?? t("mapPeek.someone"),
        avatar: r.peer?.avatar ?? null,
        message: r.message,
      }));

    // Transient updates: genuinely new rows only, so mounting the app never
    // replays twenty historical community events. Preferences are already
    // honoured upstream — a row exists only for members who opted in.
    const fresh = Math.max(SESSION_START, Date.now() - FRESHNESS_MS);
    const updates: PeekItem[] = notificationItems
      .filter((n) => !n.read_at && new Date(n.created_at).getTime() >= fresh)
      .filter((n) =>
        n.kind === "community_event_created"
          ? true
          : n.kind === "event_reminder" && ["hour", "start"].includes(reminderSlot(n) ?? ""),
      )
      .map((n) => {
        const event = n.event_id ? entities.data?.events[n.event_id] : undefined;
        const community = n.community_id ? entities.data?.communities[n.community_id] : undefined;
        const when = event ? formatMeetingTime(event.starts_at) : null;
        const reminder = n.kind === "event_reminder";
        return {
          kind: "update" as const,
          id: `update:${n.id}`,
          notificationId: n.id,
          eventId: n.event_id,
          reminder,
          title: reminder
            ? (event?.name ?? n.title)
            : community
              ? t("mapPeek.newCommunityEvent", { community })
              : n.title,
          detail: [reminder ? community : (event?.name ?? n.body), when]
            .filter(Boolean)
            .join(" · "),
        };
      })
      // Reminders for something starting now outrank a freshly created event.
      .sort((a, b) => Number(b.reminder) - Number(a.reminder));

    return [...meetings, ...his, ...updates];
  }, [entities.data, inbox.data, notificationItems, t, user]);

  // One card per underlying activity, newest actionable first — never a stack.
  const visible = items.filter((item) => !dismissed.includes(item.id));
  const item = visible[0];
  const suppressed = isSuppressedPath(pathname);
  const activeId = suppressed ? null : (item?.id ?? null);

  // A newly arriving item must never inherit the collapsed state of the one
  // before it: collapse is per-activity, not a session-wide preference.
  const previousId = useRef<string | null>(null);
  useEffect(() => {
    if (previousId.current !== activeId) {
      previousId.current = activeId;
      setCollapsed(false);
    }
  }, [activeId]);

  // Publish occupancy so the install promotion never covers a real action.
  useEffect(() => {
    setSocialActivityActive(Boolean(activeId));
    return () => setSocialActivityActive(false);
  }, [activeId]);

  if (!item || suppressed) return null;

  // Informational activity: one compact line, Open or acknowledge. Opening or
  // dismissing marks ONLY this notification read — it never RSVPs the user.
  if (item.kind === "update") {
    const acknowledge = () => {
      markRead.mutate([item.notificationId]);
      setDismissed((ids) => [...ids, item.id]);
    };
    return (
      <div className="pointer-events-none fixed inset-x-3 bottom-24 z-50 mx-auto max-w-lg">
        <div className="glass pointer-events-auto flex items-center gap-3 rounded-3xl px-3 py-2.5 shadow-sm">
          <span className="bg-social/12 text-social grid size-9 shrink-0 place-items-center rounded-full">
            {item.reminder ? (
              <CalendarClock className="size-4" aria-hidden />
            ) : (
              <CalendarPlus className="size-4" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{item.title}</p>
            <p className="truncate text-xs text-muted-foreground">{item.detail}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              size="sm"
              variant="social"
              className="h-8 px-2.5 text-xs"
              onClick={() => {
                acknowledge();
                if (item.eventId) {
                  void navigate({ to: "/event/$eventId", params: { eventId: item.eventId } });
                }
              }}
            >
              {t("mapPeek.open")}
            </Button>
            <button
              type="button"
              aria-label={t("mapPeek.dismiss")}
              onClick={acknowledge}
              className="grid size-8 place-items-center rounded-full"
            >
              <X className="size-4 text-muted-foreground" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pending = visible.filter((entry) => entry.kind !== "update").length;

  if (collapsed) {
    return (
      <div className="pointer-events-none fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-lg justify-start">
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
    <div className="pointer-events-none fixed inset-x-3 bottom-24 z-50 mx-auto max-w-lg">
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
                ? item.change
                  ? t("mapPeek.suggestsChange", { name: item.name })
                  : t("mapPeek.wantsToMeet", { name: item.name })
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
