import { useState } from "react";
import { Download, Share2, SquarePlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useI18n } from "@/i18n";

/** iOS has no install prompt — Safari requires the Share → Add to Home Screen path. */
function IOSInstructions({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>{t("install.iosTitle")}</SheetTitle>
        </SheetHeader>
        <ol className="space-y-3 pt-2 text-sm text-muted-foreground">
          <li className="flex items-start gap-3">
            <Share2 className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{t("install.iosStep1", { share: t("install.iosShare") })}</span>
          </li>
          <li className="flex items-start gap-3">
            <SquarePlus className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{t("install.iosStep2", { addToHome: t("install.iosAddToHome") })}</span>
          </li>
          <li className="flex items-start gap-3">
            <Download className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{t("install.iosStep3")}</span>
          </li>
        </ol>
      </SheetContent>
    </Sheet>
  );
}

/** Profile section: install Live Social as an app. */
export function InstallSection() {
  const { installed, ios, canPrompt, install } = usePWAInstall();
  const { t } = useI18n();
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      <GlassCard className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="block font-medium">
            {installed ? t("install.installedTitle") : t("install.title")}
          </span>
          <span className="block text-xs text-muted-foreground">
            {installed
              ? t("install.installedBody")
              : ios
                ? t("install.iosBody")
                : t("install.body")}
          </span>
        </p>
        {installed ? null : (
          <Button
            variant="live"
            size="sm"
            className="shrink-0"
            onClick={() => (canPrompt ? void install() : setSheetOpen(true))}
          >
            <Download className="size-4" aria-hidden /> {t("install.action")}
          </Button>
        )}
      </GlassCard>
      <IOSInstructions open={sheetOpen} onOpenChange={setSheetOpen} />
    </>
  );
}

/** One-time banner shown above the tab bar until installed or dismissed. */
export function InstallBanner() {
  const { installed, ios, canPrompt, canInstall, bannerDismissed, install, dismissBanner } =
    usePWAInstall();
  const { t } = useI18n();
  const [sheetOpen, setSheetOpen] = useState(false);

  if (installed || bannerDismissed || !canInstall) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 px-4">
        <div className="glass pointer-events-auto mx-auto flex max-w-lg items-center gap-3 rounded-2xl px-4 py-3">
          <Download className="text-live size-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1 text-xs">{t("install.bannerBody")}</p>
          <Button
            variant="live"
            size="sm"
            className="shrink-0"
            onClick={() => {
              if (canPrompt) void install();
              else setSheetOpen(true);
              dismissBanner();
            }}
          >
            {ios ? t("install.how") : t("install.action")}
          </Button>
          <button
            type="button"
            aria-label={t("install.dismiss")}
            className="text-muted-foreground shrink-0"
            onClick={dismissBanner}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      <IOSInstructions open={sheetOpen} onOpenChange={setSheetOpen} />
    </>
  );
}
