import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Check, ChevronRight, Clock, MapPin, Radio, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { activities, durations, findActivity, visibilities } from "@/config/activities";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { requestPosition } from "@/lib/location-consent";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/live")({
  head: () => ({
    meta: [
      { title: "Go Live — Live Social" },
      {
        name: "description",
        content:
          "Выберите активность, сценарий и длительность — и появитесь на карте за 20 секунд.",
      },
      { property: "og:title", content: "Go Live — Live Social" },
      {
        property: "og:description",
        content: "Поделитесь живым намерением и найдите людей рядом прямо сейчас.",
      },
    ],
  }),
  component: LiveFlow,
});

type Step = 0 | 1 | 2;

function LiveFlow() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<Step>(0);
  const [activityId, setActivityId] = useState<string | null>(null);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [durationId, setDurationId] = useState<string>("120");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoState, setGeoState] = useState<"idle" | "loading" | "ready" | "denied">("idle");
  const [manualPlace, setManualPlace] = useState("");
  const [note, setNote] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [notify, setNotify] = useState(true);
  const [remind, setRemind] = useState(false);

  const activity = findActivity(activityId);
  const scenario = activity?.scenarios.find((s) => s.id === scenarioId) ?? null;
  const duration = durations.find((d) => d.id === durationId)!;

  // Location is requested only when the user taps the button below.
  const useMyLocation = async () => {
    setGeoState("loading");
    const position = await requestPosition(
      "Чтобы показать вас на карте рядом с людьми, нужен доступ к местоположению.",
    );
    if (!position) {
      setGeoState("denied");
      return;
    }
    setCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
    setGeoState("ready");
  };


  const goLive = useMutation({
    mutationFn: async () => {
      const expires = new Date(Date.now() + duration.minutes * 60_000).toISOString();
      const intention = [activity?.label, scenario?.label].filter(Boolean).join(" · ");
      const { data, error } = await supabase
        .from("live_statuses")
        .insert({
          user_id: user!.id,
          started_at: new Date().toISOString(),
          is_active: true,
          intention: note.trim() ? `${intention} — ${note.trim()}` : intention,
          category: activity?.label ?? null,
          expires_at: expires,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: async (id) => {
      toast.success("Вы в эфире — вас видно на карте", {
        description: `${activity?.label} · ${scenario?.label} · ${duration.label}`,
      });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      await queryClient.invalidateQueries({ queryKey: ["live", "mine"] });
      navigate({ to: "/", search: { live: id } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const back = () => (step === 0 ? navigate({ to: "/" }) : setStep((s) => (s - 1) as Step));

  return (
    <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-3 py-2">
        <button
          type="button"
          onClick={back}
          aria-label="Назад"
          className="glass grid size-10 shrink-0 place-items-center rounded-2xl"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[0.65rem] tracking-wide text-muted-foreground uppercase">
            Шаг {step + 1} из 3
          </p>
          <h1 className="truncate text-lg font-semibold">
            {step === 0
              ? "Чем вы заняты?"
              : step === 1
                ? "Выберите сценарий"
                : "Проверьте и в эфир"}
          </h1>
        </div>
      </header>

      <div className="mb-4 flex gap-1.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn(
              "h-1 flex-1 rounded-full transition-all duration-500",
              i <= step ? "bg-gradient-live" : "bg-muted",
            )}
          />
        ))}
      </div>

      <div className="flex-1 pb-4">
        {step === 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {activities.map((item) => {
              const Icon = item.icon;
              const active = item.id === activityId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActivityId(item.id);
                    setScenarioId(null);
                    setStep(1);
                  }}
                  className={cn(
                    "glass flex flex-col items-start gap-3 rounded-3xl p-4 text-left transition-all duration-300 active:scale-[0.98]",
                    active &&
                      (item.accent === "live" ? "border-live/50 glow-live" : "border-social/50"),
                  )}
                >
                  <span
                    className={cn(
                      "grid size-10 place-items-center rounded-2xl",
                      item.accent === "live" ? "bg-live/15 text-live" : "bg-social/15 text-social",
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="text-sm font-semibold">{item.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {step === 1 && activity ? (
          <div className="space-y-2.5">
            {activity.scenarios.map((item) => {
              const active = item.id === scenarioId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setScenarioId(item.id);
                    setStep(2);
                  }}
                  className={cn(
                    "glass flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-all duration-300 active:scale-[0.99]",
                    active && "border-live/50",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{item.label}</p>
                    <p className="truncate text-xs text-muted-foreground">{item.hint}</p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              );
            })}
          </div>
        ) : null}

        {step === 2 && activity && scenario ? (
          <div className="space-y-4">
            <div className="glass rounded-3xl p-4">
              <div className="flex items-center gap-3">
                <span className="bg-gradient-live grid size-11 place-items-center rounded-2xl">
                  <Radio className="size-5 text-live-foreground" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold">{activity.label}</p>
                  <p className="text-xs text-muted-foreground">{scenario.label}</p>
                </div>
              </div>
            </div>

            <div className="glass space-y-3 rounded-3xl p-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <MapPin className="size-4 text-social" aria-hidden /> Где вы
              </div>
              <Button
                type="button"
                variant="glass"
                className="w-full"
                disabled={geoState === "loading"}
                onClick={() => void useMyLocation()}
              >
                <MapPin className="size-4 text-social" aria-hidden />
                {geoState === "ready" ? "Местоположение получено" : "Я здесь"}
              </Button>
              <p className="text-xs text-muted-foreground">
                {geoState === "ready"
                  ? "Используем ваше местоположение. Другие увидят только приблизительную зону — точные координаты не передаются"
                  : geoState === "loading"
                    ? "Определяем местоположение…"
                    : geoState === "denied"
                      ? "Без доступа к геолокации укажите место вручную"
                      : "Нажмите «Я здесь» или укажите место вручную"}
              </p>
              <Input
                value={manualPlace}
                onChange={(e) => setManualPlace(e.target.value)}
                placeholder="Изменить место (необязательно)"
              />
            </div>

            <div className="glass space-y-3 rounded-3xl p-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Clock className="size-4 text-live" aria-hidden /> Насколько долго
              </div>
              <div className="flex flex-wrap gap-2">
                {durations.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDurationId(item.id)}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300",
                      durationId === item.id
                        ? "bg-gradient-live text-live-foreground"
                        : "glass text-muted-foreground",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <Collapsible className="glass rounded-3xl px-4 py-3">
              <CollapsibleTrigger className="flex w-full items-center gap-2 text-sm font-semibold">
                <Sparkles className="size-4 text-social" aria-hidden /> Расширенные настройки
                <ChevronRight className="ml-auto size-4 text-muted-foreground" aria-hidden />
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4 pt-4">
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Кто видит статус</p>
                  <div className="flex flex-wrap gap-2">
                    {visibilities.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setVisibility(item.id)}
                        className={cn(
                          "rounded-full px-3 py-1.5 text-xs transition-all duration-300",
                          visibility === item.id
                            ? "bg-social/15 text-social"
                            : "text-muted-foreground",
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={120}
                  placeholder="Заметка (необязательно)"
                />
                <label className="flex items-center justify-between text-sm">
                  Уведомлять людей рядом
                  <Switch checked={notify} onCheckedChange={setNotify} />
                </label>
                <label className="flex items-center justify-between text-sm">
                  Напомнить за 10 минут
                  <Switch checked={remind} onCheckedChange={setRemind} />
                </label>
              </CollapsibleContent>
            </Collapsible>
          </div>
        ) : null}
      </div>

      {step === 2 ? (
        <Button
          variant="live"
          size="lg"
          className="w-full"
          disabled={goLive.isPending}
          onClick={() => goLive.mutate()}
        >
          <Check className="size-4" /> Go Live
        </Button>
      ) : null}
    </div>
  );
}
