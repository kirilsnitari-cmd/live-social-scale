/**
 * Hidden development-only control panel for the Live City Simulator.
 *
 * Never rendered in a production build (`SIMULATOR_AVAILABLE`), never visible
 * to real users: it drives the 20 demo citizens, forces relationship states
 * and keeps an event log of everything it wrote to the database.
 */
import { useMemo, useState } from "react";
import {
  CheckCircle2,
  FlaskConical,
  Play,
  Power,
  RotateCcw,
  Stethoscope,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useAuth } from "@/hooks/useAuth";
import {
  behaviorLabel,
  CITY_MODES,
  demoActionLabel,
  scenarioLabel,
  SIMULATOR_AVAILABLE,
  useDemoAction,
  useDemoBots,
  useDemoCity,
  useDemoCityMode,
  useDemoDiagnostics,
  useDemoEvents,
  useDemoHappyPath,
  useDemoPersonas,
  useDemoReset,
  useDemoSeed,
  useDemoSession,
  useDemoState,
  useDemoToggle,
  type DemoAction,
} from "@/lib/demo";
import { cn } from "@/lib/utils";
import { systemIntlLocale } from "@/i18n";

const ACTION_GROUPS: { title: string; actions: DemoAction[] }[] = [
  { title: "Приветы", actions: ["send_hi", "hi_back", "accept", "decline", "ignore"] },
  { title: "Присоединение", actions: ["join_request", "accept_join", "decline_join"] },
  {
    title: "Встречи",
    actions: ["suggest_meeting", "accept_meeting", "decline_meeting", "complete_meeting"],
  },
  { title: "Чат и жизненный цикл", actions: ["send_message", "expire", "cancel"] },
  { title: "Модерация", actions: ["block", "unblock", "report", "reset_user"] },
];

export function SimulatorPanel() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const session = useDemoSession(user?.id);
  const personas = useDemoPersonas();
  const events = useDemoEvents(user?.id);
  const state = useDemoState(user?.id, selectedId);

  const seed = useDemoSeed(user?.id);
  const reset = useDemoReset(user?.id);
  const toggle = useDemoToggle(user?.id);
  const action = useDemoAction(user?.id);
  const happyPath = useDemoHappyPath(user?.id);
  const cityMode = useDemoCityMode(user?.id);
  const diagnostics = useDemoDiagnostics(user?.id);

  const enabled = Boolean(session.data?.enabled);
  const mode = session.data?.cityMode ?? "normal";
  useDemoBots(user?.id, enabled);
  const city = useDemoCity(user?.id, enabled);

  const selected = useMemo(
    () => personas.data?.find((p) => p.id === selectedId) ?? null,
    [personas.data, selectedId],
  );

  if (!SIMULATOR_AVAILABLE || !user) return null;

  const run = (label: string, promise: Promise<unknown>) =>
    promise.then(
      () => toast.success(label),
      (error: Error) => toast.error(error.message),
    );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Симулятор живого города (dev)"
        className={cn(
          "glass fixed right-3 bottom-56 z-50 grid size-11 place-items-center rounded-2xl",
          enabled ? "text-live border-live/40" : "text-muted-foreground",
        )}
      >
        <FlaskConical className="size-4" aria-hidden />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="glass mx-auto flex max-h-[92dvh] max-w-lg flex-col rounded-t-[2rem] border-border px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2 pt-2 pb-3">
            <DrawerTitle className="flex-1 text-base">
              Симулятор живого города
              <span className="bg-live/15 text-live ml-2 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold tracking-wide uppercase">
                dev only
              </span>
            </DrawerTitle>
            <button type="button" onClick={() => setOpen(false)} aria-label="Закрыть">
              <X className="size-4 text-muted-foreground" aria-hidden />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-4">
            {/* Global controls */}
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant={enabled ? "secondary" : "default"}
                size="sm"
                disabled={toggle.isPending || seed.isPending}
                onClick={() =>
                  run(enabled ? "Симулятор уже включён" : "Симулятор включён", seed.mutateAsync())
                }
              >
                <Power className="size-3.5" aria-hidden /> ON
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={toggle.isPending}
                onClick={() => run("Симулятор выключен", toggle.mutateAsync(false))}
              >
                <Power className="size-3.5" aria-hidden /> OFF
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={reset.isPending}
                onClick={() => run("Симулятор сброшен", reset.mutateAsync())}
              >
                <RotateCcw className="size-3.5" aria-hidden /> Reset
              </Button>
            </div>
            <p className="text-[0.65rem] text-muted-foreground">
              Демо-жители помечены значком «Демо», не имеют аккаунтов и видны только вам, пока
              симулятор включён. Статус: {enabled ? "ON" : "OFF"} · {personas.data?.length ?? 0}{" "}
              персон.
            </p>
            <p className="text-[0.65rem] text-muted-foreground">
              Живой город: {city.data?.active ?? 0} активны сейчас · +{city.data?.appeared ?? 0}{" "}
              вышли · −{city.data?.expired ?? 0} завершили · {city.data?.moved ?? 0} переместились
              (обновление каждые 90 с).
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              disabled={!enabled || city.isFetching}
              onClick={() => run("Город обновлён", city.refetch())}
            >
              <RotateCcw className="size-3.5" aria-hidden /> Обновить город
            </Button>

            {/* Demo Mode self-test */}
            <div className="space-y-2">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                disabled={diagnostics.isPending}
                onClick={() =>
                  diagnostics.mutate(undefined, {
                    onSuccess: (result) => {
                      const failed = result.checks.filter((c) => !c.ok).length;
                      if (failed) toast.error(`Demo Mode: проблем — ${failed}`);
                      else toast.success("Demo Mode: всё работает");
                    },
                    onError: (error: Error) => toast.error(error.message),
                  })
                }
              >
                <Stethoscope className="size-3.5" aria-hidden />
                {diagnostics.isPending ? "Проверяем…" : "Проверить Demo Mode"}
              </Button>

              {diagnostics.data ? (
                <div className="glass space-y-2 rounded-2xl p-3">
                  <p className="text-[0.6rem] tracking-wide text-muted-foreground uppercase">
                    Результат проверки ·{" "}
                    {new Date(diagnostics.data.checkedAt).toLocaleTimeString(systemIntlLocale())}
                  </p>
                  {diagnostics.data.checks.map((check) => (
                    <div key={check.id} className="flex items-start gap-2">
                      {check.ok ? (
                        <CheckCircle2
                          className="text-social mt-0.5 size-3.5 shrink-0"
                          aria-hidden
                        />
                      ) : (
                        <XCircle className="text-live mt-0.5 size-3.5 shrink-0" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium">{check.label}</p>
                        <p className="font-mono text-[0.6rem] break-words text-muted-foreground">
                          {check.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {/* City scenario picker */}
            <div className="space-y-1.5">
              <p className="text-[0.6rem] tracking-wide text-muted-foreground uppercase">
                Сценарий города
              </p>
              <div className="grid grid-cols-2 gap-2">
                {CITY_MODES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!enabled || cityMode.isPending}
                    onClick={() => run(`Сценарий: ${item.label}`, cityMode.mutateAsync(item.id))}
                    className={cn(
                      "glass rounded-2xl px-3 py-2 text-left transition-colors disabled:opacity-50",
                      mode === item.id ? "text-live border-live/40" : "text-muted-foreground",
                    )}
                  >
                    <span className="block text-xs font-semibold">{item.label}</span>
                    <span className="block text-[0.6rem] text-muted-foreground">{item.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Persona picker */}
            <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
              {(personas.data ?? []).map((persona) => (
                <button
                  key={persona.id}
                  type="button"
                  onClick={() => setSelectedId(persona.id)}
                  className={cn(
                    "glass flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-xs",
                    selectedId === persona.id
                      ? "text-live border-live/40"
                      : "text-muted-foreground",
                  )}
                >
                  <img
                    loading="lazy"
                    decoding="async"
                    src={persona.avatar_url}
                    alt=""
                    className="size-6 rounded-full bg-muted"
                  />
                  {persona.display_name}
                </button>
              ))}
            </div>

            {selected ? (
              <div className="glass space-y-3 rounded-2xl p-3">
                <div className="flex items-start gap-3">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={selected.avatar_url}
                    alt=""
                    className="size-12 rounded-2xl bg-muted"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{selected.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {selected.activity_label} · {selected.intention} · {selected.duration_min} мин
                    </p>
                    <p className="truncate text-[0.65rem] text-muted-foreground">
                      Сценарий: {scenarioLabel[selected.scenario] ?? selected.scenario} ·{" "}
                      {behaviorLabel[selected.behavior] ?? selected.behavior}
                    </p>
                  </div>
                </div>

                <p className="text-xs">
                  <span className="text-muted-foreground">Текущее состояние: </span>
                  <span className="text-live font-mono">{state.data ?? "…"}</span>
                </p>

                <Button
                  size="sm"
                  className="w-full"
                  disabled={happyPath.isPending}
                  onClick={() => run("Happy path выполнен", happyPath.mutateAsync(selected.id))}
                >
                  <Play className="size-3.5" aria-hidden /> Run full happy path
                </Button>

                {ACTION_GROUPS.map((group) => (
                  <div key={group.title} className="space-y-1.5">
                    <p className="text-[0.6rem] tracking-wide text-muted-foreground uppercase">
                      {group.title}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {group.actions.map((id) => (
                        <button
                          key={id}
                          type="button"
                          disabled={action.isPending}
                          onClick={() =>
                            action.mutate(
                              { demoId: selected.id, action: id },
                              {
                                onSuccess: (next) => toast.success(`${id} → ${next}`),
                                onError: (error: Error) => toast.error(error.message),
                              },
                            )
                          }
                          className="glass rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                        >
                          {demoActionLabel[id]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Выберите демо-пользователя, чтобы управлять его состоянием.
              </p>
            )}

            {/* Event log */}
            <div className="space-y-1.5">
              <p className="text-[0.6rem] tracking-wide text-muted-foreground uppercase">
                Журнал событий
              </p>
              <div className="space-y-1">
                {(events.data ?? []).map((event) => (
                  <div
                    key={event.id}
                    className="glass rounded-xl px-2.5 py-1.5 font-mono text-[0.6rem] leading-relaxed text-muted-foreground"
                  >
                    <span className="text-social">
                      {new Date(event.created_at).toLocaleTimeString(systemIntlLocale())}
                    </span>{" "}
                    · {event.actor} → {event.target_id?.slice(0, 8) ?? "—"} ·{" "}
                    <span className="text-foreground">{event.action}</span>
                    <br />
                    {event.prev_state ?? "—"} → {event.next_state ?? "—"} · {event.record ?? "—"}
                  </div>
                ))}
                {!events.data?.length ? (
                  <p className="text-[0.65rem] text-muted-foreground">Событий пока нет.</p>
                ) : null}
              </div>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
