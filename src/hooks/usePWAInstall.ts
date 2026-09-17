import { useCallback, useEffect, useState } from "react";

/** The Chromium-only install event, typed locally (not in lib.dom). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const BANNER_KEY_PREFIX = "ls.install-banner.dismissed-at.v4";
const IOS_GUIDE_KEY = "ls.ios-install-guide.v2";
const DISMISS_FOR_MS = 14 * 24 * 60 * 60 * 1000;
const subscribers = new Set<() => void>();
let promptEvent: BeforeInstallPromptEvent | null = null;
let listenersAttached = false;
let installedByPrompt = false;

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari exposes standalone on navigator instead of display-mode.
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

type Platform = "ios" | "android" | "desktop";

type InstallSnapshot = {
  hydrated: boolean;
  installed: boolean;
  platform: Platform;
  iosSafari: boolean;
  bannerDismissed: boolean;
  iosGuideSeen: boolean;
  canPrompt: boolean;
};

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

function isIosSafari(platform: Platform): boolean {
  if (platform !== "ios" || typeof navigator === "undefined") return false;
  return /Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);
}

function bannerKey(platform: Platform) {
  return `${BANNER_KEY_PREFIX}.${platform}`;
}

function readDismissed(platform: Platform): boolean {
  if (typeof window === "undefined") return true;
  const dismissedAt = Number(window.localStorage.getItem(bannerKey(platform)));
  return Number.isFinite(dismissedAt) && Date.now() - dismissedAt < DISMISS_FOR_MS;
}

function readSnapshot(hydrated: boolean): InstallSnapshot {
  const platform = hydrated ? detectPlatform() : "desktop";
  const iosSafari = hydrated ? isIosSafari(platform) : false;
  return {
    hydrated,
    installed: hydrated ? isStandalone() || installedByPrompt : false,
    platform,
    iosSafari,
    bannerDismissed: hydrated ? readDismissed(platform) : true,
    iosGuideSeen: hydrated && iosSafari ? window.localStorage.getItem(IOS_GUIDE_KEY) === "1" : true,
    canPrompt: Boolean(promptEvent),
  };
}

function notifySubscribers() {
  subscribers.forEach((subscriber) => subscriber());
}

function attachInstallListeners() {
  if (listenersAttached || typeof window === "undefined") return;
  listenersAttached = true;

  const onPrompt = (event: Event) => {
    event.preventDefault();
    promptEvent = event as BeforeInstallPromptEvent;
    notifySubscribers();
  };
  const onInstalled = () => {
    installedByPrompt = true;
    promptEvent = null;
    notifySubscribers();
  };
  const onStateMaybeChanged = () => notifySubscribers();

  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  window.addEventListener("focus", onStateMaybeChanged);
  document.addEventListener("visibilitychange", onStateMaybeChanged);

  const standaloneQuery = window.matchMedia("(display-mode: standalone)");
  standaloneQuery.addEventListener("change", onStateMaybeChanged);
}

/**
 * Manifest-only installability: Android/Chromium gets the native prompt,
 * iOS gets step-by-step "Add to Home Screen" instructions.
 */
export function usePWAInstall() {
  const [snapshot, setSnapshot] = useState<InstallSnapshot>(() => readSnapshot(false));

  useEffect(() => {
    attachInstallListeners();
    const update = () => setSnapshot(readSnapshot(true));
    update();
    subscribers.add(update);
    return () => {
      subscribers.delete(update);
    };
  }, []);

  const install = useCallback(async () => {
    const event = promptEvent;
    if (!event) return "unavailable" as const;
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === "accepted") installedByPrompt = true;
      promptEvent = null;
      notifySubscribers();
      return outcome;
    } catch {
      promptEvent = null;
      notifySubscribers();
      return "unavailable" as const;
    }
    // Chrome only allows one prompt per captured event.
  }, []);

  const dismissBanner = useCallback(() => {
    const platform = detectPlatform();
    window.localStorage.setItem(bannerKey(platform), String(Date.now()));
    notifySubscribers();
  }, []);

  const ios = snapshot.platform === "ios";
  const android = snapshot.platform === "android";

  const markIosGuideSeen = useCallback(() => {
    window.localStorage.setItem(IOS_GUIDE_KEY, "1");
    notifySubscribers();
  }, []);
  const canPrompt = snapshot.canPrompt;
  const canInstall = !snapshot.installed && (canPrompt || android || snapshot.iosSafari);

  return {
    hydrated: snapshot.hydrated,
    installed: snapshot.installed,
    platform: snapshot.platform,
    ios,
    android,
    iosSafari: snapshot.iosSafari,
    iosGuideSeen: snapshot.iosGuideSeen,
    markIosGuideSeen,
    canPrompt,
    /** iOS instructions are available only in Safari; Android gets native prompt or Chrome fallback. */
    canInstall,
    bannerDismissed: snapshot.bannerDismissed,
    install,
    dismissBanner,
  };
}
