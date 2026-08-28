/**
 * The moment right after an event is published.
 *
 * Create → Copy → Share is the intended flow, so the link actions are primary
 * and the map is no longer an automatic redirect. All sharing behaviour comes
 * from `shareEvent`, so this screen can never drift from other surfaces.
 */
import { useState } from "react";
import { Check, Copy, Link2, PenLine, Plus, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { eventShareUrl, shareEvent, type ShareableEvent } from "@/lib/share";

export function EventSuccessPanel({
  event,
  onView,
  onEdit,
  onCreateAnother,
}: {
  event: ShareableEvent;
  onView: () => void;
  onEdit: () => void;
  onCreateAnother: () => void;
}) {
  const { t, locale } = useI18n();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const url = eventShareUrl(event.id);

  const copyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error("clipboard unavailable");
      }
      setCopied(true);
      toast.success(t("eventSuccessPanel.k1"));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("eventSuccessPanel.k2"));
    }
  };

  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await shareEvent(event, t, locale);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="animate-scale-in space-y-5 py-4">
      <div className="text-center">
        <span className="bg-gradient-live glow-live animate-scale-in mx-auto grid size-16 place-items-center rounded-full">
          <Check className="size-8 text-live-foreground" strokeWidth={3} aria-hidden />
        </span>
        <div className="animate-fade-in mt-4 space-y-1.5">
          <p className="text-lg font-semibold">{t("eventSuccessPanel.k5")}</p>
          <p className="mx-auto max-w-xs text-sm text-muted-foreground">{t("ui.k101")}</p>
        </div>
      </div>

      <div className="glass flex items-center gap-2 rounded-2xl px-3 py-2.5 text-xs">
        <Link2 className="text-social size-4 shrink-0" aria-hidden />
        <span className="truncate text-muted-foreground">{url}</span>
      </div>

      <div className="space-y-2">
        <Button variant="live" size="lg" className="w-full" onClick={() => void copyLink()}>
          {copied ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? t("eventSuccessPanel.k3") : t("eventSuccessPanel.k4")}
        </Button>
        <Button
          variant="social"
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() => void share()}
        >
          <Share2 className="size-4" aria-hidden />
          {t("ui.k26")}
        </Button>
        <Button variant="glass" size="lg" className="w-full" onClick={onView}>
          {t("ui.k53")}
        </Button>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <PenLine className="size-4" aria-hidden />
            {t("ui.k102")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onCreateAnother}>
            <Plus className="size-4" aria-hidden />
            {t("ui.k103")}
          </Button>
        </div>
      </div>
    </div>
  );
}
