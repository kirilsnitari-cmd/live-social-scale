/**
 * Personal agenda — everything the user is going to attend in real life.
 *
 * The agenda is derived from real rows only: `event_participants` joined to
 * `events`. Nothing here is cached in component state, so joining or leaving
 * an event updates the agenda instantly through the shared query cache and a
 * realtime subscription on participation rows.
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";
import { requestPosition } from "@/lib/location-consent";
import { fetchEventCommunities, eventCoverSrc, type EventCommunity } from "@/lib/event-community";
import { lazyLabels, systemIntlLocale } from "@/i18n";

export type AgendaPerson = { id: string; display_name: string | null; avatar: string | null };

export type AgendaEvent = {
  id: string;
  name: string;
  description: string | null;
  place: string;
  city: string | null;
  starts_at: string;
  ends_at: string | null;
  capacity: number | null;
  visibility: string;
  status: string;
  host_id: string;
  lat: number | null;
  lng: number | null;
  host: AgendaPerson | null;
  going: number;
  interested: number;
  attendees: AgendaPerson[];
  mine: "going" | "interested";
  isHost: boolean;
  isFull: boolean;
  remaining: number | null;
  /** Community that hosts this event, `null` for a city event. */
  community: EventCommunity | null;
  /** Stored cover path; use `cover_src` to render. */
  cover_url: string | null;
  /** Event cover, or the community cover as fallback. */
  cover_src: string | null;
};

export type EventState = "today" | "upcoming" | "soon" | "live" | "finished" | "cancelled" | "full";

/** Legacy rows without `ends_at` are treated as two hours long. */
export const EVENT_FALLBACK_DURATION_MS = 2 * 60 * 60 * 1000;

/** "Starting soon" window before `starts_at`. */
export const EVENT_SOON_MS = 60 * 60 * 1000;

/** Single source of truth for when an event is over. */
export function eventEndsAtMs(event: { starts_at: string; ends_at?: string | null }): number {
  const end = event.ends_at ? new Date(event.ends_at).getTime() : NaN;
  if (Number.isFinite(end)) return end;
  const start = new Date(event.starts_at).getTime();
  return Number.isFinite(start) ? start + EVENT_FALLBACK_DURATION_MS : NaN;
}

export type EventPhase = "upcoming" | "soon" | "live" | "finished";

/** Upcoming → Starting soon → Live Now → Finished, derived only from time. */
export function eventPhase(event: { starts_at: string; ends_at?: string | null }): EventPhase {
  const now = Date.now();
  const start = new Date(event.starts_at).getTime();
  const end = eventEndsAtMs(event);
  if (Number.isFinite(end) && end <= now) return "finished";
  if (Number.isFinite(start) && start <= now) return "live";
  if (Number.isFinite(start) && start - EVENT_SOON_MS <= now) return "soon";
  return "upcoming";
}

export function eventState(event: {
  starts_at: string;
  ends_at?: string | null;
  status: string;
  isFull?: boolean;
}): EventState {
  if (event.status === "cancelled") return "cancelled";
  const phase = eventPhase(event);
  if (phase === "finished") return "finished";
  if (phase === "live") return "live";
  if (phase === "soon") return "soon";
  if (event.isFull) return "full";
  if (new Date(event.starts_at).toDateString() === new Date().toDateString()) return "today";
  return "upcoming";
}

export const eventStateLabel = lazyLabels<EventState>({
  today: "status.eventState.today",
  upcoming: "status.eventState.upcoming",
  soon: "status.eventState.soon",
  live: "status.eventState.live",
  finished: "status.eventState.finished",
  cancelled: "status.eventState.cancelled",
  full: "status.eventState.full",
});

export const eventStateTone: Record<
  EventState,
  "live" | "social" | "neutral" | "danger" | "warning"
> = {
  today: "social",
  upcoming: "neutral",
  soon: "warning",
  live: "live",
  finished: "neutral",
  cancelled: "danger",
  full: "warning",
};

/**
 * Time-based statuses must flip without a page refresh: this ticks every 30s so
 * any component reading `eventPhase`/`eventState` re-renders on its own.
 */
export function useNowTick(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function formatEventWhen(iso: string) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(systemIntlLocale(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** "чт, 7 авг, 19:00 – 21:00" — one line with both ends of the event. */
export function formatEventRange(startsAt: string, endsAt?: string | null) {
  const start = formatEventWhen(startsAt);
  if (!endsAt) return start;
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return start;
  const sameDay = new Date(startsAt).toDateString() === end.toDateString();
  const endLabel = new Intl.DateTimeFormat(systemIntlLocale(), {
    ...(sameDay ? {} : { weekday: "short", day: "numeric", month: "short" }),
    hour: "2-digit",
    minute: "2-digit",
  }).format(end);
  return `${start} – ${endLabel}`;
}

export const agendaKey = (userId: string | null | undefined) => [
  "events",
  "agenda",
  userId ?? null,
];

/** Every event the signed-in user joined, decorated with organiser + attendees. */
export function useAgenda(userId: string | null | undefined) {
  return useQuery({
    queryKey: agendaKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<AgendaEvent[]> => {
      const [{ data: mine, error }, { data: hosted, error: hostedError }] = await Promise.all([
        supabase.from("event_participants").select("status, event_id").eq("user_id", userId!),
        supabase.from("events").select("id").eq("host_id", userId!),
      ]);
      if (error) throw error;
      if (hostedError) throw hostedError;

      const ids = [
        ...new Set([
          ...(mine ?? []).map((row) => row.event_id),
          ...(hosted ?? []).map((row) => row.id),
        ]),
      ];
      if (!ids.length) return [];

      const { data: events, error: eventsError } = await supabase
        .from("events")
        .select(
          "id, name, description, place, city, starts_at, ends_at, capacity, visibility, status, host_id, lat, lng, community_id, cover_url",
        )
        .in("id", ids);
      if (eventsError) throw eventsError;
      if (!events?.length) return [];

      const { data: participants } = await supabase
        .from("event_participants")
        .select("event_id, user_id, status")
        .in(
          "event_id",
          events.map((e) => e.id),
        );

      const rows = participants ?? [];
      const profileIds = [
        ...new Set([
          ...events.map((e) => e.host_id),
          ...rows.filter((r) => r.status === "going").map((r) => r.user_id),
        ]),
      ];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .in("id", profileIds);
      const avatars = await resolveAvatars((profiles ?? []).map((p) => p.avatar_url));
      const [communities, covers] = await Promise.all([
        fetchEventCommunities(events.map((e) => e.community_id)),
        resolveAvatars(events.map((e) => e.cover_url)),
      ]);
      const decorate = (id: string): AgendaPerson | null => {
        const p = (profiles ?? []).find((row) => row.id === id);
        if (!p) return null;
        return {
          id: p.id,
          display_name: p.display_name,
          avatar: (p.avatar_url ? avatars.get(p.avatar_url) : null) ?? null,
        };
      };

      return events
        .map((event) => {
          const own = (mine ?? []).find((row) => row.event_id === event.id);
          const forEvent = rows.filter((r) => r.event_id === event.id);
          const going = forEvent.filter((r) => r.status === "going");
          const isFull = event.capacity != null && going.length >= event.capacity;
          const community = event.community_id
            ? (communities.get(event.community_id) ?? null)
            : null;
          return {
            ...event,
            community,
            cover_src: eventCoverSrc(
              (event.cover_url ? covers.get(event.cover_url) : null) ?? null,
              community,
            ),
            host: decorate(event.host_id),
            going: going.length,
            interested: forEvent.filter((r) => r.status === "interested").length,
            attendees: going
              .slice(0, 12)
              .map((r) => decorate(r.user_id))
              .filter(Boolean) as AgendaPerson[],
            mine: (own?.status as "going" | "interested") ?? "going",
            isHost: event.host_id === userId,
            isFull,
            remaining: event.capacity != null ? Math.max(0, event.capacity - going.length) : null,
          } satisfies AgendaEvent;
        })
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
    },
  });
}

/** Live participation updates: counts and agenda membership stay in sync. */
export function useRealtimeAgenda(userId: string | null | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`agenda-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_participants" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["events"] });
        void queryClient.invalidateQueries({ queryKey: ["event"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["events"] });
        void queryClient.invalidateQueries({ queryKey: ["event"] });
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, userId]);
}

/**
 * One-shot device position — used only to show distance to a venue.
 * Silent by design: it never opens a permission prompt, so nothing asks for
 * location just because a page rendered. It resolves only for users who already
 * allowed location through an explicit action.
 */
export function useDeviceLocation() {
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    let active = true;
    void requestPosition("", {
      silent: true,
      geo: { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
    }).then((result) => {
      if (!active || !result) return;
      setPosition({ lat: result.coords.latitude, lng: result.coords.longitude });
    });
    return () => {
      active = false;
    };
  }, []);

  return position;
}

/** Public profile of another member — organiser or participant. */
export function usePersonProfile(personId: string | null | undefined) {
  return useQuery({
    queryKey: ["person", personId ?? null],
    enabled: Boolean(personId),
    queryFn: async () => {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("id, display_name, username, avatar_url, bio, city, interests, is_demo")
        .eq("id", personId!)
        .maybeSingle();
      if (error) throw error;
      if (!profile) return null;

      const avatars = await resolveAvatars([profile.avatar_url]);

      const [{ data: memberships }, { data: hosted }] = await Promise.all([
        supabase
          .from("community_members")
          .select("status, community:communities(id, name, category, visibility, member_count)")
          .eq("user_id", personId!)
          .eq("status", "member"),
        supabase
          .from("events")
          .select("id, name, place, starts_at, status, visibility")
          .eq("host_id", personId!)
          .order("starts_at", { ascending: false })
          .limit(10),
      ]);

      return {
        ...profile,
        avatar: (profile.avatar_url ? avatars.get(profile.avatar_url) : null) ?? null,
        communities: (memberships ?? []).map((row) => row.community).filter(Boolean) as {
          id: string;
          name: string;
          category: string | null;
        }[],
        hosted: hosted ?? [],
      };
    },
  });
}
