import { useCallback, useEffect, useState } from "react";

/** The Chromium-only install event, typed locally (not in lib.dom). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const BANNER_KEY = "ls.install-banner.dismissed-at";
const IOS_GUIDE_KEY = "ls.ios-install-guide.v2";
const DISMISS_FOR_MS = 14 * 24 * 60 * 60 * 1000;

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari exposes standalone on navigator instead of display-mode.
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

type Platform = "ios" | "android" | "desktop";

/**
 * UA-based platform split. Touch support alone never implies iOS — Android
 * phones are touch devices too, and iPadOS reports itself as Macintosh.
 */
function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  // iPadOS 13+ desktop-mode: Macintosh UA + real touch points, and never Android.
  const iPadOS =
    /Macintosh/.test(ua) &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1;
  if (iPadOS) return "ios";
  return "desktop";
}

/**
 * Manifest-only installability: Android/Chromium gets the native prompt,
 * iOS gets step-by-step "Add to Home Screen" instructions.
 */
export function usePWAInstall() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [bannerDismissed, setBannerDismissed] = useState(true);
  const [iosGuideSeen, setIosGuideSeen] = useState(true);

  useEffect(() => {
    setInstalled(isStandalone());
    setPlatform(detectPlatform());
    const dismissedAt = Number(window.localStorage.getItem(BANNER_KEY));
    setBannerDismissed(Number.isFinite(dismissedAt) && Date.now() - dismissedAt < DISMISS_FOR_MS);
    setIosGuideSeen(window.localStorage.getItem(IOS_GUIDE_KEY) === "1");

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
    // Chrome only allows one prompt per captured event.
    setPromptEvent(null);
    return outcome;
  }, [promptEvent]);

  const dismissBanner = useCallback(() => {
    window.localStorage.setItem(BANNER_KEY, String(Date.now()));
    setBannerDismissed(true);
  }, []);

  const ios = platform === "ios";
  const android = platform === "android";
  const iosSafari =
    ios &&
    typeof navigator !== "undefined" &&
    /Safari/i.test(navigator.userAgent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);

  const markIosGuideSeen = useCallback(() => {
    window.localStorage.setItem(IOS_GUIDE_KEY, "1");
    setIosGuideSeen(true);
  }, []);
  const canPrompt = Boolean(promptEvent);

  return {
    installed,
    platform,
    ios,
    android,
    iosSafari,
    iosGuideSeen,
    markIosGuideSeen,
    canPrompt,
    /** iOS never fires the prompt event; Android/desktop get manual fallbacks. */
    canInstall: !installed && (canPrompt || ios || android),
    bannerDismissed,
    install,
    dismissBanner,
  };
}
