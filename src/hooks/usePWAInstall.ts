import { useCallback, useEffect, useState } from "react";

/** The Chromium-only install event, typed locally (not in lib.dom). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const BANNER_KEY = "ls.install-banner.dismissed";

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari exposes standalone on navigator instead of display-mode.
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/**
 * Manifest-only installability: Android/Chromium gets the native prompt,
 * iOS gets step-by-step "Add to Home Screen" instructions.
 */
export function usePWAInstall() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(true);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIOS());
    setBannerDismissed(window.localStorage.getItem(BANNER_KEY) === "1");

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!promptEvent) return "unavailable" as const;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === "accepted") setInstalled(true);
    setPromptEvent(null);
    return outcome;
  }, [promptEvent]);

  const dismissBanner = useCallback(() => {
    window.localStorage.setItem(BANNER_KEY, "1");
    setBannerDismissed(true);
  }, []);

  return {
    installed,
    ios,
    canPrompt: Boolean(promptEvent),
    /** iOS never fires the prompt event, so we show instructions instead. */
    canInstall: Boolean(promptEvent) || (ios && !installed),
    bannerDismissed,
    install,
    dismissBanner,
  };
}
