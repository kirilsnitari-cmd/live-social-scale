import { Radio, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { openCreate } from "@/components/create/create-store";
import { useMyLiveStatus, useStopLive } from "@/lib/live-status";
import { useI18n, translate, getLocale } from "@/i18n";
import { categoryLabel } from "@/config/liveActivities";

function remaining(expiresAt: string): string {
  const min = Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60_000));
  if (min < 60) return translate(getLocale(), "liveStatusCard.k1", { min });
  return translate(getLocale(), "liveStatusCard.k2", { hours: Math.round(min / 60) });
}

/** The user's own live check-in: state, time left and an immediate stop. */
export function LiveStatusCard({ userId }: { userId?: string }) {
  const { t } = useI18n();
  const status = useMyLiveStatus(userId);
  const stop = useStopLive(userId);

  if (!status.data) {
    return (
      <GlassCard className="live-action-card flex items-center justify-between gap-3 p-4">
        <p className="min-w-0 text-sm">
          <span className="block font-semibold">{t("liveStatusCard.k4")}</span>
          <span className="block truncate text-xs text-muted-foreground">{t("ui.k91")}</span>
        </p>
        <Button
          variant="gradient"
          size="sm"
          className="shrink-0"
          onClick={() => openCreate("live")}
        >
          <Radio className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{t("ui.k92")}</span>
        </Button>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="live-action-card border-live/45 flex items-center justify-between gap-3 p-4 glow-live">
      <p className="min-w-0 text-sm">
        <span className="text-live flex items-center gap-1.5 truncate font-semibold">
          <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
          {categoryLabel(status.data.category) || t("goLiveForm.k5")}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {status.data.intention} · {remaining(status.data.expires_at)}
        </span>
      </p>
      <Button
        variant="glass"
        size="sm"
        className="shrink-0"
        disabled={stop.isPending}
        onClick={() => stop.mutate()}
      >
        <Square className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{t("ui.k93")}</span>
      </Button>
    </GlassCard>
  );
}
