/**
 * Mutual Hi → activity invitation.
 *
 * This sheet is the moment the product is built around: two people already
 * said Hi, so the only question left is *what do we do in real life and when*.
 * No chat is offered here on purpose.
 */
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { buildMeetingLabel, meetingActivities } from "@/config/meetingActivities";
import { cn } from "@/lib/utils";
import { useI18n, type TranslateFn } from "@/i18n";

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

export function InviteSheet({
  open,
  onOpenChange,
  peerName,
  busy,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peerName: string;
  busy?: boolean;
  onSubmit: (input: { label: string; at: string | null }) => void;
}) {
  const { t } = useI18n();
  const [activityId, setActivityId] = useState<string>("coffee");
  const [timeId, setTimeId] = useState<string>("now");
  const [custom, setCustom] = useState("");
  const [place, setPlace] = useState("");

  const activity = useMemo(
    () => meetingActivities.find((a) => a.id === activityId) ?? meetingActivities[0],
    [activityId],
  );
  const timeOption = timeOptions(t).find((t) => t.id === timeId) ?? timeOptions(t)[0];

  const submit = () => {
    onSubmit({
      label: buildMeetingLabel(activity.id, place),
      at: toIso(timeOption, custom),
    });
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-base">{t("inviteSheet.k8")}</DrawerTitle>
          <DrawerDescription className="text-xs">
            Выберите активность — {peerName} получит приглашение, а не переписку.
          </DrawerDescription>
        </DrawerHeader>

        <div className="space-y-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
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
            {timeOptions(t).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTimeId(t.id)}
                aria-pressed={t.id === timeId}
                className={cn(
                  "glass rounded-full px-3 py-1.5 text-[0.7rem] transition-colors",
                  t.id === timeId ? "bg-social/15 text-social" : "text-muted-foreground",
                )}
              >
                {t.label}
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
            onChange={(e) => setPlace(e.target.value)}
            maxLength={120}
            placeholder={t("inviteSheet.k6", { hint: activity.placeHint })}
            aria-label={t("eventForm.k29")}
            className="glass h-11 w-full rounded-2xl px-4 text-sm outline-none placeholder:text-muted-foreground"
          />

          <Button variant="live" className="w-full" disabled={busy} onClick={submit}>
            Отправить приглашение
          </Button>
          <p className="text-center text-[0.65rem] text-muted-foreground">
            Появится временная панель координации — только на время встречи, без переписки.
          </p>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
