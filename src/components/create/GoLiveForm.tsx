import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check, MapPin, Radio } from "lucide-react";
import { toast } from "sonner";

import { Chip, Field, FormCard } from "@/components/create/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NOTE_MAX,
  findLiveActivity,
  liveActivities,
  liveDurations,
  liveRadii,
} from "@/config/liveActivities";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

/** Step 1 of the "+" flow: publish a live intention on the map. */
export function GoLiveForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activityId, setActivityId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [durationId, setDurationId] = useState("60");
  const [radiusId, setRadiusId] = useState("1500");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoState, setGeoState] = useState<"loading" | "ready" | "denied">("loading");

  const activity = findLiveActivity(activityId);
  const duration = liveDurations.find((d) => d.id === durationId)!;
  const radius = liveRadii.find((r) => r.id === radiusId)!;

  useEffect(() => {
    if (!("geolocation" in navigator)) return setGeoState("denied");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoState("ready");
      },
      () => setGeoState("denied"),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  const goLive = useMutation({
    mutationFn: async () => {
      const intention = note.trim() ? `${activity!.label} — ${note.trim()}` : activity!.label;
      const { data, error } = await supabase
        .from("live_statuses")
        .insert({
          user_id: user!.id,
          intention,
          category: activity!.label,
          expires_at: new Date(Date.now() + duration.minutes * 60_000).toISOString(),
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          radius_m: radius.meters,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: async (id) => {
      toast.success("Вы в эфире — вас видно на карте", {
        description: `${activity?.label} · ${duration.label} · ${radius.label}`,
      });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      onDone();
      navigate({ to: "/", search: { live: id } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-4">
      <FormCard>
        <Field label="Активность">
          <div className="grid grid-cols-3 gap-2">
            {liveActivities.map((item) => {
              const Icon = item.icon;
              const active = item.id === activityId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivityId(item.id)}
                  aria-pressed={active}
                  className={cn(
                    "glass flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 transition-all duration-300 active:scale-95",
                    active &&
                      (item.accent === "live"
                        ? "border-live/60 glow-live"
                        : "border-social/60 text-social"),
                  )}
                >
                  <Icon
                    className={cn(
                      "size-5",
                      active
                        ? item.accent === "live"
                          ? "text-live"
                          : "text-social"
                        : "text-muted-foreground",
                    )}
                    aria-hidden
                  />
                  <span className="text-[0.68rem] font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>
        </Field>
      </FormCard>

      <FormCard>
        <Field label="Заметка" hint={`${note.length}/${NOTE_MAX} символов`}>
          <Input
            value={note}
            maxLength={NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Например: свободен до вечера"
          />
        </Field>

        <Field label="Длительность">
          <div className="flex flex-wrap gap-2">
            {liveDurations.map((item) => (
              <Chip
                key={item.id}
                active={durationId === item.id}
                onClick={() => setDurationId(item.id)}
              >
                {item.label}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Радиус видимости" hint={radius.hint}>
          <div className="flex flex-wrap gap-2">
            {liveRadii.map((item) => (
              <Chip
                key={item.id}
                accent="social"
                active={radiusId === item.id}
                onClick={() => setRadiusId(item.id)}
              >
                {item.label}
              </Chip>
            ))}
          </div>
        </Field>

        <p className="flex items-start gap-2 text-[0.68rem] text-muted-foreground">
          <MapPin className="text-social mt-0.5 size-3.5 shrink-0" aria-hidden />
          {geoState === "ready"
            ? "Показываем только приблизительную зону — точные координаты скрыты."
            : geoState === "loading"
              ? "Определяем местоположение…"
              : "GPS недоступен — статус появится в центре города."}
        </p>
      </FormCard>

      <Button
        variant="live"
        size="lg"
        className="w-full"
        disabled={!activity || goLive.isPending}
        onClick={() => goLive.mutate()}
      >
        {goLive.isPending ? (
          <Radio className="size-4 animate-pulse" aria-hidden />
        ) : (
          <Check className="size-4" aria-hidden />
        )}
        Опубликовать на карте
      </Button>
    </div>
  );
}
