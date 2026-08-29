/**
 * Mutual Hi → activity invitation, and the same sheet is reused for every
 * counter-proposal: both participants negotiate time and place with identical
 * rights. No chat is offered here on purpose.
 *
 * The sheet always tries to resolve an *exact* point (lat/lng) so Directions
 * can never send someone to a same-named venue in another district.
 */
import { useEffect, useMemo, useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  buildMeetingLabel,
  meetingActivities,
  parseMeetingLabel,
} from "@/config/meetingActivities";
import { geocodeAddress } from "@/lib/geocode";
import { requestPosition } from "@/lib/location-consent";
import { cn } from "@/lib/utils";
import { useI18n, type TranslateFn } from "@/i18n";
import { userMessage } from "@/lib/errors";

type TimeOption = { id: string; label: string; minutes: number | null };

const timeOptions = (t: TranslateFn): TimeOption[] => [
  { id: "now", label: t("inviteSheet.k1"), minutes: 0 },
  { id: "30", label: t("inviteSheet.k2"), minutes: 30 },
  { id: "60", label: t("inviteSheet.k3"), minutes: 60 },
  { id: "custom", label: t("inviteSheet.k4"), minutes: null },
];

function toIso(option: TimeOption, custom: string): string | null {
  if (option.minutes !== null) {
    return new Date(Date.now() + option.minutes * 60_000).toISOString();
  }
  if (!custom) return null;
  const [h, m] = custom.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const date = new Date();
  date.setHours(h, m, 0, 0);
  if (date.getTime() < Date.now() - 60_000) date.setDate(date.getDate() + 1);
  return date.toISOString();
}

export type InvitePayload = {
  label: string;
  at: string | null;
  lat: number | null;
  lng: number | null;
};

export function InviteSheet({
  open,
  onOpenChange,
  peerName,
  busy,
  onSubmit,
  /** Existing plan, when this sheet is used to negotiate a change. */
  current,
  submitLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peerName: string;
  busy?: boolean;
  onSubmit: (input: InvitePayload) => void;
  current?: { label: string | null; lat: number | null; lng: number | null } | null;
  submitLabel?: string;
}) {
  const { t } = useI18n();
  const [activityId, setActivityId] = useState<string>("coffee");
  const [timeId, setTimeId] = useState<string>("now");
  const [custom, setCustom] = useState("");
  const [place, setPlace] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [resolving, setResolving] = useState(false);

  // Re-opening the sheet for an existing plan starts from that plan, so a
  // counter-proposal is an edit, not a blank form.
  useEffect(() => {
    if (!open) return;
    const parsed = parseMeetingLabel(current?.label);
    if (parsed.activity) setActivityId(parsed.activity.id);
    setPlace(parsed.place ?? "");
    setCoords(
      current?.lat != null && current?.lng != null ? { lat: current.lat, lng: current.lng } : null,
    );
  }, [open, current?.label, current?.lat, current?.lng]);

  const activity = useMemo(
    () => meetingActivities.find((a) => a.id === activityId) ?? meetingActivities[0],
    [activityId],
  );
  const timeOption = timeOptions(t).find((o) => o.id === timeId) ?? timeOptions(t)[0];

  const findOnMap = async () => {
    setResolving(true);
    try {
      const result = await geocodeAddress(place.trim());
      if (!result) {
        toast.error(t("inviteSheet.k10"));
        return;
      }
      setCoords({ lat: result.lat, lng: result.lng });
      toast.success(result.label);
    } catch (error) {
      toast.error(userMessage(error));
    } finally {
      setResolving(false);
    }
  };

  const setPointHere = async () => {
    setResolving(true);
    const position = await requestPosition(t("inviteSheet.k11"));
    setResolving(false);
    if (!position) {
      toast.error(t("eventForm.k8"));
      return;
    }
    setCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
    if (!place.trim()) setPlace(t("eventForm.k9"));
  };

  const submit = () => {
    onSubmit({
      label: buildMeetingLabel(activity.id, place),
      at: toIso(timeOption, custom),
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    });
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-base">{t("inviteSheet.k8")}</DrawerTitle>
          <DrawerDescription className="text-xs">
            {t("sys.inviteHint", { name: peerName })}
          </DrawerDescription>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-3 gap-2">
            {meetingActivities.map((a) => {
              const active = a.id === activityId;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setActivityId(a.id)}
                  aria-pressed={active}
                  className={cn(
                    "glass flex flex-col items-center gap-1 rounded-2xl px-2 py-3 text-[0.7rem] transition-all duration-300",
                    active
                      ? a.accent === "live"
                        ? "bg-live/15 text-live ring-live/40 ring-1"
                        : "bg-social/15 text-social ring-social/40 ring-1"
                      : "text-muted-foreground",
                  )}
                >
                  <span className="text-lg leading-none" aria-hidden>
                    {a.emoji}
                  </span>
                  {a.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            {timeOptions(t).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setTimeId(option.id)}
                aria-pressed={option.id === timeId}
                className={cn(
                  "glass rounded-full px-3 py-1.5 text-[0.7rem] transition-colors",
                  option.id === timeId ? "bg-social/15 text-social" : "text-muted-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          {timeId === "custom" ? (
            <input
              type="time"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              aria-label={t("inviteSheet.k5")}
              className="glass h-11 w-full rounded-2xl px-4 text-sm outline-none"
            />
          ) : null}

          <input
            value={place}
            onChange={(e) => {
              setPlace(e.target.value);
              setCoords(null);
            }}
            maxLength={120}
            placeholder={t("inviteSheet.k6", { hint: activity.placeHint })}
            aria-label={t("eventForm.k29")}
            className="glass h-11 w-full rounded-2xl px-4 text-sm outline-none placeholder:text-muted-foreground"
          />

          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={place.trim().length < 3 || resolving}
                onClick={() => void findOnMap()}
              >
                <MapPin className="size-4" aria-hidden />
                {t("ui.k14")}
              </Button>
              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={resolving}
                onClick={() => void setPointHere()}
              >
                <LocateFixed className="size-4" aria-hidden />
                {t("ui.k15")}
              </Button>
            </div>
            <p className="text-[0.65rem] text-muted-foreground">
              {coords
                ? t("inviteSheet.k12", {
                    lat: coords.lat.toFixed(5),
                    lng: coords.lng.toFixed(5),
                  })
                : t("inviteSheet.k13")}
            </p>
          </div>

          <Button variant="live" className="w-full" disabled={busy} onClick={submit}>
            {submitLabel ?? t("ui.k51")}
          </Button>
          <p className="text-center text-[0.65rem] text-muted-foreground">{t("ui.k52")}</p>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
