import { useCallback, useEffect, useState } from "react";

import {
  attachInstallPromptListeners,
  hasPromptEvent,
  promptEventReceived,
  runInstallPrompt,
  subscribeInstallState,
  wasInstalledByPrompt,
  type InstallOutcome,
} from "@/lib/install-prompt";

const BANNER_KEY_PREFIX = "ls.install-banner.dismissed-at.v4";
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

type InstallSnapshot = {
  hydrated: boolean;
  installed: boolean;
  platform: Platform;
  iosSafari: boolean;
  bannerDismissed: boolean;
  iosGuideSeen: boolean;
  canPrompt: boolean;
  promptReceived: boolean;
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
    installed: hydrated ? isStandalone() || wasInstalledByPrompt() : false,
    platform,
    iosSafari,
    bannerDismissed: hydrated ? readDismissed(platform) : true,
    iosGuideSeen: hydrated && iosSafari ? window.localStorage.getItem(IOS_GUIDE_KEY) === "1" : true,
    canPrompt: hasPromptEvent(),
    promptReceived: promptEventReceived(),
  };
}

/**
 * Manifest-only installability: Android/Chromium gets the native prompt,
 * iOS gets step-by-step "Add to Home Screen" instructions.
 */
export function usePWAInstall() {
  const [snapshot, setSnapshot] = useState<InstallSnapshot>(() => readSnapshot(false));

  useEffect(() => {
    attachInstallPromptListeners();
    const update = () => setSnapshot(readSnapshot(true));
    update();
    return subscribeInstallState(update);
  }, []);

  const install = useCallback(async (): Promise<InstallOutcome> => runInstallPrompt(), []);

  const dismissBanner = useCallback(() => {
    const platform = detectPlatform();
    window.localStorage.setItem(bannerKey(platform), String(Date.now()));
    setSnapshot(readSnapshot(true));
  }, []);

  const ios = snapshot.platform === "ios";
  const android = snapshot.platform === "android";

  const markIosGuideSeen = useCallback(() => {
    window.localStorage.setItem(IOS_GUIDE_KEY, "1");
    setSnapshot(readSnapshot(true));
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
    promptReceived: snapshot.promptReceived,
    /** iOS instructions are available only in Safari; Android gets native prompt or Chrome fallback. */
    canInstall,
    bannerDismissed: snapshot.bannerDismissed,
    install,
    dismissBanner,
  };
}
