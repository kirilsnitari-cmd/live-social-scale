import { useState } from "react";
import { Download, MoreVertical, Share2, SquarePlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useSocialActivityActive } from "@/lib/bottom-overlay";
import { useI18n } from "@/i18n";

/**
 * Manual instructions, per platform:
 * iOS has no install prompt (Safari Share → Add to Home Screen), Android Chrome
 * only needs this when `beforeinstallprompt` never fired.
 */
function InstallInstructions({
  open,
  onOpenChange,
  ios,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  ios: boolean;
}) {
  const { t } = useI18n();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>{ios ? t("installApp.k9") : t("installApp.k14")}</SheetTitle>
        </SheetHeader>
        {ios ? (
          <ol className="space-y-3 pt-2 text-sm text-muted-foreground">
            <li className="flex items-start gap-3">
              <Share2 className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {t("ui.k67")}
                <span className="text-foreground font-medium">{t("installApp.k10")}</span>
                {t("ui.k68")}
              </span>
            </li>
            <li className="flex items-start gap-3">
              <SquarePlus className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {t("ui.k69")}
                <span className="text-foreground font-medium">{t("installApp.k11")}</span>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Download className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{t("installApp.k12")}</span>
            </li>
          </ol>
        ) : (
          <div className="flex items-start gap-3 pt-2 text-sm text-muted-foreground">
            <MoreVertical className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{t("installApp.k15")}</p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Profile section: install LiveSocial as an app. */
export function InstallSection() {
  const { t } = useI18n();
  const { installed, ios, canPrompt, canInstall, install } = usePWAInstall();
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      <GlassCard className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="block font-medium">
            {installed ? t("installApp.k1") : t("installApp.k2")}
          </span>
          <span className="block text-xs text-muted-foreground">
            {installed ? t("installApp.k3") : ios ? t("installApp.k4") : t("installApp.k5")}
          </span>
        </p>
        {installed || !canInstall ? null : (
          <Button
            variant="live"
            size="sm"
            onClick={() => (canPrompt ? void install() : setSheetOpen(true))}
          >
            <Download className="size-4" aria-hidden />
            {t("installApp.k7")}
          </Button>
        )}
      </GlassCard>
      <InstallInstructions open={sheetOpen} onOpenChange={setSheetOpen} ios={ios} />
    </>
  );
}

/** One-time banner shown above the tab bar until installed or dismissed. */
export function InstallBanner() {
  const { t } = useI18n();
  const { installed, ios, canPrompt, canInstall, bannerDismissed, install, dismissBanner } =
    usePWAInstall();
  const [sheetOpen, setSheetOpen] = useState(false);
  // An actionable social card owns the bottom slot: install promotion waits.
  const socialActivityActive = useSocialActivityActive();

  if (installed || bannerDismissed || !canInstall || socialActivityActive) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 px-4">
        <div className="glass pointer-events-auto mx-auto flex max-w-lg items-center gap-3 rounded-2xl px-4 py-3">
          <Download className="text-live size-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1 text-xs">{t("installApp.k13")}</p>
          <Button
            variant="live"
            size="sm"
            onClick={() => {
              if (canPrompt) void install();
              else setSheetOpen(true);
              dismissBanner();
            }}
          >
            {ios ? t("installApp.k6") : t("installApp.k7")}
          </Button>
          <button
            type="button"
            aria-label={t("installApp.k8")}
            className="text-muted-foreground"
            onClick={dismissBanner}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      <InstallInstructions open={sheetOpen} onOpenChange={setSheetOpen} ios={ios} />
    </>
  );
}
