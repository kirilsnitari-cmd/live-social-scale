import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Check, MapPin, Radio } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { Chip, Field, FormCard } from "@/components/create/primitives";
import { SuccessPanel } from "@/components/create/SuccessPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  LIVE_MAX_MINUTES,
  NOTE_MAX,
  findLiveActivity,
  liveActivities,
  liveDurations,
  liveRadii,
} from "@/config/liveActivities";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { deactivateMyStatuses } from "@/lib/live-status";
import { clearLocationDenial, requestPosition } from "@/lib/location-consent";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";

/**
 * Step 1 of the "+" flow: publish a live intention on the map.
 * The "meetup" variant is the lightweight format — an activity, a note and a
 * duration, published in well under 30 seconds.
 */
export function GoLiveForm({
  onDone,
  variant = "live",
  presetCommunityId = null,
  presetCommunityName = null,
}: {
  onDone: () => void;
  variant?: "live" | "meetup";
  /** When opened from a community page, the status is attached to it. */
  presetCommunityId?: string | null;
  /** Only used to label the community map after publishing. */
  presetCommunityName?: string | null;
}) {
  const { t } = useI18n();
  const meetup = variant === "meetup";
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [activityId, setActivityId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [durationId, setDurationId] = useState("60");
  const [radiusId, setRadiusId] = useState("1500");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  // "blocked" = the browser/user denied the permission, "skipped" = the user
  // deliberately chose to go Live without appearing on the map.
  const [geoState, setGeoState] = useState<"idle" | "loading" | "ready" | "blocked" | "skipped">(
    "idle",
  );
  const [publishedId, setPublishedId] = useState<string | null>(null);

  const activity = findLiveActivity(activityId);
  const duration = liveDurations.find((d) => d.id === durationId)!;
  const radius = liveRadii.find((r) => r.id === radiusId)!;

  // Location is never requested on mount: the native permission dialog is only
  // reached when the user explicitly taps t("goLiveForm.k1").
  const applyMyLocation = async () => {
    setGeoState("loading");
    const position = await requestPosition(t("goLiveForm.k2"));
    if (!position) {
      setGeoState("blocked");
      return;
    }
    setCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
    setGeoState("ready");
  };

  /** A remembered denial is cleared so the browser can be asked one more time. */
  const retryLocation = async () => {
    clearLocationDenial();
    await applyMyLocation();
  };

  const goLive = useMutation({
    mutationFn: async () => {
      const base = meetup ? t("goLiveForm.k3", { activity: activity!.label }) : activity!.label;
      const intention = note.trim() ? `${base} — ${note.trim()}` : base;
      // Only one active check-in at a time.
      await deactivateMyStatuses(user!.id);
      const { data, error } = await supabase
        .from("live_statuses")
        .insert({
          user_id: user!.id,
          intention,
          category: activity!.id,
          started_at: new Date().toISOString(),
          is_active: true,
          expires_at: new Date(
            Date.now() + Math.min(duration.minutes, LIVE_MAX_MINUTES) * 60_000,
          ).toISOString(),
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          radius_m: radius.meters,
          community_id: presetCommunityId,
        })

        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      await queryClient.invalidateQueries({ queryKey: ["live", "mine"] });
      setPublishedId(id);
    },
    onError: (error: Error) => toast.error(userMessage(error)),
  });

  if (publishedId) {
    return (
      <SuccessPanel
        title={meetup ? t("goLiveForm.k4") : t("goLiveForm.k5")}
        description={
          coords
            ? t("goLiveForm.k6", {
                activity: activity?.label ?? "",
                duration: duration.label,
                radius: radius.label,
              })
            : t("goLiveForm.k7", { activity: activity?.label ?? "", duration: duration.label })
        }
        shareTitle="LiveSocial"
        shareText={
          meetup
            ? t("goLiveForm.k8", { activity: activity?.label ?? "", duration: duration.label })
            : t("goLiveForm.k9", { activity: activity?.label ?? "", duration: duration.label })
        }
        onViewMap={() => {
          onDone();
          // Community Live only exists on its community map, so the focus link
          // must open that canonical map mode instead of the city map.
          navigate({
            to: "/",
            search: presetCommunityId
              ? {
                  live: publishedId,
                  community: presetCommunityId,
                  ...(presetCommunityName ? { cname: presetCommunityName } : {}),
                }
              : { live: publishedId },
          });
        }}
        onDone={onDone}
      />
    );
  }

  return (
    <div className="space-y-4">
      <FormCard>
        <Field label={meetup ? t("goLiveForm.k10") : t("goLiveForm.k11")}>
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
        <Field
          label={t("goLiveForm.k12")}
          hint={t("goLiveForm.k13", { count: note.length, max: NOTE_MAX })}
        >
          <Input
            value={note}
            maxLength={NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            placeholder={meetup ? t("goLiveForm.k14") : t("goLiveForm.k15")}
          />
        </Field>

        <Field label={t("goLiveForm.k16")}>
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

        <Field label={t("goLiveForm.k17")} hint={radius.hint}>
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

        <Field label={t("goLiveForm.k18")}>
          <p className="mb-2 text-[0.72rem] text-muted-foreground">{t("goLiveForm.k2")}</p>

          {geoState === "ready" ? (
            <p className="text-social flex items-start gap-2 text-[0.7rem]">
              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t("ui.k70")}
            </p>
          ) : geoState === "blocked" ? (
            <div className="space-y-2">
              <p className="flex items-start gap-2 text-[0.7rem] text-muted-foreground">
                <MapPin className="text-live mt-0.5 size-3.5 shrink-0" aria-hidden />
                {t("ui.k71")}
              </p>
              <div className="grid gap-2">
                <Button type="button" variant="glass" onClick={() => void retryLocation()}>
                  <MapPin className="text-social size-4" aria-hidden />
                  {t("ui.k72")}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setGeoState("skipped")}>
                  {t("ui.k73")}
                </Button>
              </div>
            </div>
          ) : geoState === "skipped" ? (
            <div className="space-y-2">
              <p className="text-live flex items-start gap-2 text-[0.7rem] font-medium">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {t("ui.k74")}
              </p>
              <Button
                type="button"
                variant="glass"
                className="w-full"
                onClick={() => void applyMyLocation()}
              >
                <MapPin className="text-social size-4" aria-hidden />
                {t("goLiveForm.k1")}
              </Button>
            </div>
          ) : (
            <div className="grid gap-2">
              <Button
                type="button"
                variant="glass"
                disabled={geoState === "loading"}
                onClick={() => void applyMyLocation()}
              >
                <MapPin className="text-social size-4" aria-hidden />
                {geoState === "loading" ? t("goLiveForm.k19") : t("goLiveForm.k1")}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setGeoState("skipped")}>
                {t("ui.k73")}
              </Button>
            </div>
          )}
        </Field>
      </FormCard>

      <Button
        variant="gradient"
        size="lg"
        className="w-full"
        // The location choice is deliberate: allow it, or knowingly skip the map.
        disabled={!activity || goLive.isPending || geoState === "idle" || geoState === "loading"}
        onClick={() => goLive.mutate()}
      >
        {goLive.isPending ? (
          <Radio className="size-4 animate-pulse" aria-hidden />
        ) : (
          <Check className="size-4" aria-hidden />
        )}
        {meetup ? t("goLiveForm.k20") : coords ? t("goLiveForm.k21") : t("goLiveForm.k22")}
      </Button>
    </div>
  );
}
