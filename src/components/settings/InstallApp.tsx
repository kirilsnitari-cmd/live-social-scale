import { useEffect, useId, useState } from "react";
import { Download, Home, MoreVertical, Share2, SquarePlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useSocialActivityActive } from "@/lib/bottom-overlay";
import { useI18n } from "@/i18n";

let activeInstallSheetId: string | null = null;
const sheetSubscribers = new Set<() => void>();

function notifySheetSubscribers() {
  sheetSubscribers.forEach((subscriber) => subscriber());
}

function useInstallSheetState() {
  const sheetId = useId();
  const [open, setOpenState] = useState(false);

  useEffect(() => {
    const sync = () => setOpenState(activeInstallSheetId === sheetId);
    sheetSubscribers.add(sync);
    sync();
    return () => {
      sheetSubscribers.delete(sync);
      if (activeInstallSheetId === sheetId) {
        activeInstallSheetId = null;
        notifySheetSubscribers();
      }
    };
  }, [sheetId]);

  const setOpen = (next: boolean) => {
    activeInstallSheetId = next ? sheetId : activeInstallSheetId === sheetId ? null : activeInstallSheetId;
    notifySheetSubscribers();
  };

  return [open, setOpen] as const;
}

/**
 * Manual instructions, per platform. iOS/iPadOS Safari has no programmatic
 * install: the only path is Share → Add to Home Screen, so the sheet says so
 * explicitly instead of implying a one-tap App Store style install.
 */
export function InstallInstructions({
  open,
  onOpenChange,
  android,
  iosSafari = true,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  android?: boolean;
  iosSafari?: boolean;
}) {
  const { t } = useI18n();
  if (!iosSafari && !android) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>
            {iosSafari ? t("installApp.iosTitle") : t("installApp.androidTitle")}
          </SheetTitle>
        </SheetHeader>
        {iosSafari ? (
          <div className="space-y-3 pt-1">
            <p className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium">
              <Share2 className="text-social size-3.5" aria-hidden />
              {t("installApp.iosInstruction")}
            </p>
            <ol className="space-y-3 text-sm text-muted-foreground">
              <li className="flex items-start gap-3">
                <Share2 className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {t("ui.k67")}
                  <span className="text-foreground font-medium">{t("installApp.iosShare")}</span>
                  {t("ui.k68")}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <SquarePlus className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {t("ui.k69")}
                  <span className="text-foreground font-medium">{t("installApp.iosAddToHome")}</span>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Download className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{t("installApp.iosConfirm")}</span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="flex items-start gap-3 pt-2 text-sm text-muted-foreground">
            <MoreVertical className="text-social mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{t("installApp.androidFallback")}</p>
          </div>
        )}
        <Button variant="live" className="mt-5 w-full" onClick={() => onOpenChange(false)}>
          {t("installApp.gotIt")}
        </Button>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Reusable install CTA. Never disappears just because the instruction sheet was
 * opened — only a confidently detected standalone launch hides it.
 */
export function InstallCta({
  variant = "glass",
  size = "lg",
  className,
}: {
  variant?: "glass" | "live";
  size?: "sm" | "lg";
  className?: string;
}) {
  const { t } = useI18n();
  const { installed, android, iosSafari, canPrompt, canInstall, install } = usePWAInstall();
  const [sheetOpen, setSheetOpen] = useInstallSheetState();

  if (installed || !canInstall) return null;

  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={async () => {
          if (canPrompt) {
            const outcome = await install();
            if (outcome === "unavailable") setSheetOpen(true);
            return;
          }
          setSheetOpen(true);
        }}
      >
        <Home className="size-4" aria-hidden />
        {android ? t("installApp.androidButton") : t("installApp.iosButton")}
      </Button>
      <InstallInstructions
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        android={android}
        iosSafari={iosSafari}
      />
    </>
  );
}

/** Profile/Settings section: install LiveSocial as an app. */
export function InstallSection() {
  const { t } = useI18n();
  const { installed, android, iosSafari, canInstall } = usePWAInstall();

  if (installed || !canInstall) return null;

  return (
    <GlassCard className="flex items-center justify-between gap-3">
      <p className="min-w-0 text-sm">
        <span className="block font-medium">
          {android ? t("installApp.androidTitle") : t("installApp.iosTitle")}
        </span>
        <span className="block text-xs text-muted-foreground">
          {android ? t("installApp.androidFallback") : iosSafari ? t("installApp.iosInstruction") : t("installApp.k5")}
        </span>
      </p>
      <InstallCta size="sm" className="shrink-0" />
    </GlassCard>
  );
}

/** One-time banner shown above the tab bar until installed or dismissed. */
export function InstallBanner() {
  const { t } = useI18n();
  const {
    installed,
    android,
    iosSafari,
    iosGuideSeen,
    markIosGuideSeen,
    canPrompt,
    canInstall,
    bannerDismissed,
    install,
    dismissBanner,
  } = usePWAInstall();
  const [sheetOpen, setSheetOpen] = useInstallSheetState();

  // iOS has no native install prompt. Show the instructions once, after the
  // interface has settled, so first-time Safari visitors cannot miss the path.
  useEffect(() => {
    if (installed || !iosSafari || iosGuideSeen || bannerDismissed) return;
    const timer = window.setTimeout(() => {
      setSheetOpen(true);
      markIosGuideSeen();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [installed, iosSafari, iosGuideSeen, bannerDismissed, markIosGuideSeen]);
  // An actionable social card owns the bottom slot: install promotion waits.
  const socialActivityActive = useSocialActivityActive();

  if (installed || bannerDismissed || !canInstall || socialActivityActive) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 px-4">
        <div className="glass pointer-events-auto mx-auto flex max-w-lg items-center gap-3 rounded-2xl px-4 py-3">
          <Download className="text-live size-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1 text-xs">
            {android ? t("installApp.androidBanner") : t("installApp.iosBanner")}
          </p>
          <Button
            variant="live"
            size="sm"
            onClick={async () => {
              if (canPrompt) {
                const outcome = await install();
                if (outcome !== "unavailable") return;
              }
              setSheetOpen(true);
            }}
          >
            {android ? t("installApp.androidButton") : t("installApp.k6")}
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
      <InstallInstructions
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        android={android}
        iosSafari={iosSafari}
      />
    </>
  );
}
