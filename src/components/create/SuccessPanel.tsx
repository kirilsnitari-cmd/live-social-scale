import { Check, Map, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

/**
 * Shared "it's live" moment after publishing. Small celebration, one clear
 * next step, no dead end.
 */
export function SuccessPanel({
  title,
  description,
  onViewMap,
  shareTitle,
  shareText,
  onDone,
}: {
  title: string;
  description: string;
  onViewMap?: () => void;
  shareTitle?: string;
  shareText?: string;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const share = async () => {
    const url = typeof window !== "undefined" ? window.location.origin : "";
    const payload = { title: shareTitle ?? title, text: shareText ?? description, url };
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(payload);
        return;
      }
      await navigator.clipboard.writeText(`${payload.text} ${url}`.trim());
      toast.success(t("eventSuccessPanel.k1"));
    } catch {
      // The user dismissed the native share sheet — nothing to report.
    }
  };

  return (
    <div className="animate-scale-in space-y-5 py-4 text-center">
      <span className="bg-gradient-live glow-live animate-scale-in mx-auto grid size-16 place-items-center rounded-full">
        <Check className="size-8 text-live-foreground" strokeWidth={3} aria-hidden />
      </span>
      <div className="animate-fade-in space-y-1.5">
        <p className="text-lg font-semibold">{title}</p>
        <p className="mx-auto max-w-xs text-sm text-muted-foreground">{description}</p>
      </div>

      <div className="space-y-2 text-left">
        {onViewMap ? (
          <Button variant="live" size="lg" className="w-full" onClick={onViewMap}>
            <Map className="size-4" aria-hidden />
            {t("ui.k25")}
          </Button>
        ) : null}
        <Button variant="glass" size="lg" className="w-full" onClick={share}>
          <Share2 className="size-4" aria-hidden />
          {t("ui.k26")}
        </Button>
        <Button variant="ghost" size="lg" className="w-full" onClick={onDone}>
          {t("ui.k27")}
        </Button>
      </div>
    </div>
  );
}
