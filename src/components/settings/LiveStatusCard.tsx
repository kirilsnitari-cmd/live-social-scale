import { Radio, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { openCreate } from "@/components/create/create-store";
import { useMyLiveStatus, useStopLive } from "@/lib/live-status";

function remaining(expiresAt: string): string {
  const min = Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60_000));
  if (min < 60) return `осталось ${min} мин`;
  return `осталось ~${Math.round(min / 60)} ч`;
}

/** The user's own live check-in: state, time left and an immediate stop. */
export function LiveStatusCard({ userId }: { userId?: string }) {
  const status = useMyLiveStatus(userId);
  const stop = useStopLive(userId);

  if (!status.data) {
    return (
      <GlassCard className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="block font-medium">Вы не в эфире</span>
          <span className="block text-xs text-muted-foreground">
            Опубликуйте намерение — люди рядом увидят вас на карте.
          </span>
        </p>
        <Button variant="live" size="sm" onClick={() => openCreate("live")}>
          <Radio className="size-4" aria-hidden /> В эфир
        </Button>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="flex items-center justify-between gap-3">
      <p className="min-w-0 text-sm">
        <span className="text-live block truncate font-medium">
          {status.data.category ?? "Вы в эфире"}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {status.data.intention} · {remaining(status.data.expires_at)}
        </span>
      </p>
      <Button variant="glass" size="sm" disabled={stop.isPending} onClick={() => stop.mutate()}>
        <Square className="size-4" aria-hidden /> Остановить
      </Button>
    </GlassCard>
  );
}
