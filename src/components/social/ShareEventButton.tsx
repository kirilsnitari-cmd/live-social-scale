/**
 * The single Share control used by every event surface.
 *
 * It owns nothing but the pending state: all URL, text, native-share and
 * clipboard behaviour lives in `shareEvent`, so no surface can drift.
 */
import { useState } from "react";
import { Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { shareEvent, type ShareableEvent } from "@/lib/share";
import { cn } from "@/lib/utils";

export function ShareEventButton({
  event,
  variant = "glass",
  size,
  withLabel = true,
  className,
}: {
  event: ShareableEvent | null | undefined;
  variant?: "glass" | "live" | "social" | "outline" | "ghost";
  size?: "icon" | "sm" | "lg" | "default";
  withLabel?: boolean;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);

  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await shareEvent(event, t, locale);
    } finally {
      setBusy(false);
    }
  };

  const label = busy ? t("share.preparing") : t("share.event");

  return (
    <Button
      type="button"
      variant={variant}
      size={withLabel ? size : (size ?? "icon")}
      className={cn("min-w-0 max-w-full", className)}
      disabled={busy || !event}
      aria-label={t("share.event")}
      onClick={() => void onShare()}
    >
      <Share2 className="size-4 shrink-0" aria-hidden />
      {withLabel ? <span className="truncate">{label}</span> : null}
    </Button>
  );
}
