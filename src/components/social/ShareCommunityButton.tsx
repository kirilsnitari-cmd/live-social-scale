/**
 * The single Share control used by every community surface.
 *
 * It has its own copy and its own URL builder, so sharing a community can never
 * surface event wording or an event error.
 */
import { useState } from "react";
import { Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { shareCommunity, type ShareableCommunity } from "@/lib/share";
import { cn } from "@/lib/utils";

export function ShareCommunityButton({
  community,
  variant = "glass",
  size,
  withLabel = true,
  className,
}: {
  community: ShareableCommunity | null | undefined;
  variant?: "glass" | "live" | "social" | "outline" | "ghost";
  size?: "icon" | "sm" | "lg" | "default";
  withLabel?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await shareCommunity(community, t);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={withLabel ? size : (size ?? "icon")}
      className={cn(className)}
      disabled={busy || !community}
      aria-label={t("shareCommunity.action")}
      onClick={() => void onShare()}
    >
      <Share2 className="size-4" aria-hidden />
      {withLabel ? (busy ? t("share.preparing") : t("shareCommunity.action")) : null}
    </Button>
  );
}
