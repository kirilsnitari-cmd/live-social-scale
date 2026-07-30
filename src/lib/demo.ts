/**
 * Development-only "Live City Simulator".
 *
 * 20 deterministic demo citizens live in the database behind an `is_demo`
 * flag. They are invisible to everyone whose simulator session is off, they
 * can never sign in (no auth user), and every surface that renders them shows
 * a "Демо" badge. Nothing here ships to production users: the panel is gated
 * on `import.meta.env.DEV` and the data is filtered by row level security.
 */
import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useInbox } from "@/lib/social";

/** The panel and the bots only exist in a development build. */
export const SIMULATOR_AVAILABLE = import.meta.env.DEV;

export type DemoPersona = {
  id: string;
  sort: number;
  display_name: string;
  bio: string;
  avatar_url: string;
  interests: string[];
  activity: string;
  activity_label: string;
  intention: string;
  duration_min: number;
  scenario: string;
  behavior: string;
  reply: string;
};

export type DemoEvent = {
  id: string;
  actor: string;
  actor_id: string | null;
  target_id: string | null;
  action: string;
  prev_state: string | null;
  next_state: string | null;
  record: string | null;
  created_at: string;
};

export type DemoAction =
  | "send_hi"
  | "hi_back"
  | "accept"
  | "decline"
  | "ignore"
  | "join_request"
  | "accept_join"
  | "decline_join"
  | "suggest_meeting"
  | "accept_meeting"
  | "decline_meeting"
  | "complete_meeting"
  | "send_message"
  | "expire"
  | "cancel"
  | "block"
  | "unblock"
  | "report"
  | "reset_user";

export const demoActionLabel: Record<DemoAction, string> = {
  send_hi: "Send Hi",
  hi_back: "Hi Back",
  accept: "Accept",
  decline: "Decline",
  ignore: "Ignore",
  join_request: "Join Request",
  accept_join: "Accept Join",
  decline_join: "Decline Join",
  suggest_meeting: "Suggest Meeting",
  accept_meeting: "Accept Meeting",
  decline_meeting: "Decline Meeting",
  complete_meeting: "Complete Meeting",
  send_message: "Bot Message",
  expire: "Expire",
  cancel: "Cancel",
  block: "Block",
  unblock: "Unblock",
  report: "Report",
  reset_user: "Reset User",
};

export const scenarioLabel: Record<string, string> = {
  none: "Нет взаимодействия",
  outgoing_hi: "Отправлен привет",
  incoming_hi: "Входящий привет",
  mutual: "Взаимный привет",
  join_pending: "Запрос на присоединение",
  join_accepted: "Присоединение принято",
  join_declined: "Присоединение отклонено",
  meeting_proposed_them: "Встреча предложена вам",
  meeting_proposed_me: "Вы предложили встречу",
  meeting_accepted: "Встреча подтверждена",
  meeting_declined: "Встреча отклонена",
  meeting_completed: "Встреча состоялась",
  chat: "Связь с перепиской",
  expired: "Истёкший запрос",
  cancelled: "Отменённый запрос",
  blocked: "Заблокирован",
  reported: "Отправлена жалоба",
};

export const behaviorLabel: Record<string, string> = {
  instant: "Отвечает сразу",
  delayed: "Отвечает с задержкой",
  ignore: "Игнорирует",
  accept: "Принимает",
  decline: "Отклоняет",
  message: "Пишет сообщение",
};

/** Scenarios that shape how busy the demo city feels. */
export type CityMode = "normal" | "quiet_evening" | "rush_hour" | "after_rain";

export const CITY_MODES: { id: CityMode; label: string; hint: string }[] = [
  { id: "normal", label: "Обычный день", hint: "~18 человек, все активности" },
  { id: "quiet_evening", label: "Тихий вечер", hint: "~8 человек · кофе, прогулки, кино" },
  { id: "rush_hour", label: "Пиковый час", hint: "~38 человек · коворкинг, обед, нетворкинг" },
  { id: "after_rain", label: "После дождя", hint: "~12 человек · только в помещениях" },
];

/** Is the simulator session on for the current developer? */
export function useDemoSession(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["demo", "session", userId],
    enabled: Boolean(userId) && SIMULATOR_AVAILABLE,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demo_sim")
        .select("enabled, city_mode")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return {
        enabled: Boolean(data?.enabled),
        cityMode: ((data as { city_mode?: string } | null)?.city_mode ?? "normal") as CityMode,
      };
    },
  });
}

/** Switch the demo city scenario and immediately re-tick the world. */
export function useDemoCityMode(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (mode: CityMode) => {
      const { error } = await supabase.rpc("demo_set_city_mode", { _mode: mode });
      if (error) throw error;
      const { error: tickError } = await supabase.rpc("demo_tick");
      if (tickError) throw tickError;
      return mode;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["demo"] });
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
    },
  });
}

export function useDemoPersonas() {
  return useQuery({
    queryKey: ["demo", "personas"],
    enabled: SIMULATOR_AVAILABLE,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demo_personas")
        .select(
          "id, sort, display_name, bio, avatar_url, interests, activity, activity_label, intention, duration_min, scenario, behavior, reply",
        )
        .order("sort");
      if (error) throw error;
      return (data ?? []) as DemoPersona[];
    },
  });
}

export function useDemoEvents(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["demo", "events", userId],
    enabled: Boolean(userId) && SIMULATOR_AVAILABLE,
    refetchInterval: 4000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demo_events")
        .select(
          "id, actor, actor_id, target_id, action, prev_state, next_state, record, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return (data ?? []) as DemoEvent[];
    },
  });
}

/** Invalidate everything the simulator can touch. */
function useRefreshAll(userId: string | null | undefined) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["demo"] });
    void queryClient.invalidateQueries({ queryKey: ["inbox", userId] });
    void queryClient.invalidateQueries({ queryKey: ["blocks", userId] });
    void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
  };
}

export function useDemoSeed(userId: string | null | undefined) {
  const refresh = useRefreshAll(userId);
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("demo_seed");
      if (error) throw error;
      return data as number;
    },
    onSuccess: refresh,
  });
}

export function useDemoReset(userId: string | null | undefined) {
  const refresh = useRefreshAll(userId);
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("demo_reset");
      if (error) throw error;
      return data as number;
    },
    onSuccess: refresh,
  });
}

export function useDemoToggle(userId: string | null | undefined) {
  const refresh = useRefreshAll(userId);
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase.rpc("demo_set_enabled", { _enabled: enabled });
      if (error) throw error;
      return enabled;
    },
    onSuccess: refresh,
  });
}

export function useDemoAction(userId: string | null | undefined) {
  const refresh = useRefreshAll(userId);
  return useMutation({
    mutationFn: async (input: { demoId: string; action: DemoAction }) => {
      const { data, error } = await supabase.rpc("demo_action", {
        _demo: input.demoId,
        _action: input.action,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: refresh,
  });
}

export function useDemoHappyPath(userId: string | null | undefined) {
  const refresh = useRefreshAll(userId);
  return useMutation({
    mutationFn: async (demoId: string) => {
      const { data, error } = await supabase.rpc("demo_happy_path", { _demo: demoId });
      if (error) throw error;
      return data as string;
    },
    onSuccess: refresh,
  });
}

/** Resolved relationship state for one demo user, straight from the database. */
export function useDemoState(userId: string | null | undefined, demoId: string | null) {
  return useQuery({
    queryKey: ["demo", "state", userId, demoId],
    enabled: Boolean(userId && demoId) && SIMULATOR_AVAILABLE,
    refetchInterval: 4000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("demo_state", {
        _owner: userId!,
        _demo: demoId!,
      });
      if (error) throw error;
      return data as string;
    },
  });
}

/**
 * The living demo city: every tick some citizens go offline, the rest drift a
 * few hundred metres and change what they are up to, and offline personas come
 * back with a fresh intention — so the map is never empty in development.
 */
export function useDemoCity(userId: string | null | undefined, enabled: boolean) {
  const queryClient = useQueryClient();
  const active = SIMULATOR_AVAILABLE && Boolean(userId) && enabled;

  return useQuery({
    queryKey: ["demo", "city", userId],
    enabled: active,
    refetchInterval: active ? 90_000 : false,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("demo_tick");
      if (error) throw error;
      void queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      return data as { active: number; appeared: number; expired: number; moved: number };
    },
  });
}

export type DemoCheck = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};

export type DemoDiagnostics = {
  checkedAt: string;
  checks: DemoCheck[];
};

/**
 * "Проверить Demo Mode" — a one-shot self-test of the simulator: personas,
 * the demo_tick scheduler, live demo statuses and whether the map query
 * actually returns those rows to the current session.
 */
export function useDemoDiagnostics(userId: string | null | undefined) {
  return useMutation({
    mutationFn: async (): Promise<DemoDiagnostics> => {
      const checks: DemoCheck[] = [];
      const nowIso = new Date().toISOString();

      // 1. Demo personas present
      const personas = await supabase
        .from("demo_personas")
        .select("id", { count: "exact", head: true });
      const personaCount = personas.count ?? 0;
      checks.push({
        id: "personas",
        label: "demo_personas в базе",
        ok: !personas.error && personaCount > 0,
        detail: personas.error ? personas.error.message : `${personaCount} персон`,
      });

      // 2. Simulator session
      const session = await supabase
        .from("demo_sim")
        .select("enabled, city_mode")
        .eq("user_id", userId!)
        .maybeSingle();
      const enabled = Boolean(session.data?.enabled);
      checks.push({
        id: "session",
        label: "Demo Mode включён",
        ok: enabled,
        detail: session.error
          ? session.error.message
          : enabled
            ? `ON · сценарий ${session.data?.city_mode ?? "normal"}`
            : "OFF — демо-жители скрыты RLS",
      });

      // 3. demo_tick alive
      const tick = await supabase.rpc("demo_tick");
      const tickData = tick.data as {
        active?: number;
        appeared?: number;
        expired?: number;
        moved?: number;
        enabled?: boolean;
      } | null;
      checks.push({
        id: "tick",
        label: "demo_tick отвечает",
        ok: !tick.error && Boolean(tickData?.enabled),
        detail: tick.error
          ? tick.error.message
          : `active ${tickData?.active ?? 0} · +${tickData?.appeared ?? 0} · −${tickData?.expired ?? 0} · move ${tickData?.moved ?? 0}`,
      });

      // 4. Active demo statuses
      const statuses = await supabase
        .from("live_statuses")
        .select("id", { count: "exact", head: true })
        .eq("is_demo", true)
        .gt("expires_at", nowIso);
      const activeCount = statuses.count ?? 0;
      checks.push({
        id: "statuses",
        label: "Активные демо-статусы",
        ok: !statuses.error && activeCount > 0,
        detail: statuses.error ? statuses.error.message : `${activeCount} активных сейчас`,
      });

      // 5. Map query parity — exactly what LiveMap asks for
      const mapRows = await supabase
        .from("live_statuses")
        .select("id, user_id, intention, category, expires_at, approx_lat, approx_lng, is_demo")
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(40);
      const rows = mapRows.data ?? [];
      const demoRows = rows.filter((r) => r.is_demo);
      const withCoords = demoRows.filter((r) => r.approx_lat != null && r.approx_lng != null);
      const authorIds = [...new Set(demoRows.map((r) => r.user_id))];
      const profiles = authorIds.length
        ? await supabase.from("profiles").select("id").in("id", authorIds)
        : { data: [], error: null };
      const namedCount = profiles.data?.length ?? 0;
      checks.push({
        id: "map",
        label: "Карта видит демо-жителей",
        ok:
          !mapRows.error &&
          demoRows.length > 0 &&
          withCoords.length === demoRows.length &&
          namedCount === authorIds.length,
        detail: mapRows.error
          ? mapRows.error.message
          : `${demoRows.length}/${rows.length} демо в выборке · ${withCoords.length} с координатами · ${namedCount}/${authorIds.length} профилей`,
      });

      return { checkedAt: new Date().toISOString(), checks };
    },
  });
}

const BEHAVIOR_DELAY: Record<string, number | null> = {
  instant: 1200,
  accept: 2500,
  decline: 2500,
  message: 2000,
  delayed: 9000,
  ignore: null,
};

/**
 * Scripted bot behaviour — no external AI, just the persona's template.
 * Runs only while the developer panel is mounted (development builds).
 */
export function useDemoBots(userId: string | null | undefined, enabled: boolean) {
  const personas = useDemoPersonas();
  const inbox = useInbox(userId);
  const action = useDemoAction(userId);
  const handled = useRef(new Set<string>());
  const actionRef = useRef(action);
  actionRef.current = action;

  const outgoing = inbox.data?.outgoing;
  const connections = inbox.data?.connections;

  useEffect(() => {
    if (!SIMULATOR_AVAILABLE || !enabled || !userId || !personas.data?.length) return;
    const byId = new Map(personas.data.map((p) => [p.id, p] as const));
    const timers: ReturnType<typeof setTimeout>[] = [];

    const schedule = (key: string, delay: number | null, act: DemoAction, demoId: string) => {
      if (delay === null || handled.current.has(key)) return;
      handled.current.add(key);
      timers.push(
        setTimeout(() => {
          actionRef.current.mutate({ demoId, action: act });
        }, delay),
      );
    };

    for (const request of outgoing ?? []) {
      const persona = byId.get(request.recipient_id);
      if (!persona) continue;
      const delay = BEHAVIOR_DELAY[persona.behavior] ?? null;
      const reply: DemoAction = persona.behavior === "decline" ? "decline" : "hi_back";
      schedule(`req:${request.id}`, delay, reply, persona.id);
      if (persona.behavior === "message") {
        schedule(`msg:${request.id}`, (delay ?? 0) + 2500, "send_message", persona.id);
      }
    }

    for (const connection of connections ?? []) {
      const peerId = connection.user_a === userId ? connection.user_b : connection.user_a;
      const persona = byId.get(peerId);
      if (!persona) continue;
      if (connection.meeting_status !== "proposed") continue;
      if (connection.meeting_proposed_by !== userId) continue;
      const delay = BEHAVIOR_DELAY[persona.behavior] ?? null;
      const reply: DemoAction =
        persona.behavior === "decline" ? "decline_meeting" : "accept_meeting";
      schedule(`meet:${connection.id}:${connection.meeting_at ?? ""}`, delay, reply, persona.id);
    }

    return () => timers.forEach(clearTimeout);
  }, [enabled, userId, personas.data, outgoing, connections]);
}
