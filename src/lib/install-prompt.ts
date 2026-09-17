/**
 * Shared beforeinstallprompt store.
 *
 * Chromium fires `beforeinstallprompt` very early — often before React has
 * hydrated. Listening from inside a component effect misses the event entirely,
 * which is why the Android "Install" button used to fall back to the manual
 * instruction sheet. This module attaches the listener at import time (client
 * entry) and keeps the event in module scope so every screen shares it.
 */

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallOutcome = "accepted" | "dismissed" | "unavailable";

const subscribers = new Set<() => void>();

let promptEvent: BeforeInstallPromptEvent | null = null;
let promptReceived = false;
let installedByPrompt = false;
let listenersAttached = false;

function notify() {
  subscribers.forEach((subscriber) => subscriber());
}

export function subscribeInstallState(listener: () => void) {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

export function hasPromptEvent() {
  return promptEvent !== null;
}

export function promptEventReceived() {
  return promptReceived;
}

export function wasInstalledByPrompt() {
  return installedByPrompt;
}

/**
 * Runs the native install prompt. Must be called directly from a user gesture:
 * `prompt()` is the first awaited call so the activation is still valid.
 */
export async function runInstallPrompt(): Promise<InstallOutcome> {
  const event = promptEvent;
  if (!event) return "unavailable";
  try {
    const choice = event.userChoice;
    await event.prompt();
    const { outcome } = await choice;
    if (outcome === "accepted") installedByPrompt = true;
    // Chrome allows a captured event to be used only once.
    promptEvent = null;
    notify();
    return outcome;
  } catch {
    promptEvent = null;
    notify();
    return "unavailable";
  }
}

export function attachInstallPromptListeners() {
  if (listenersAttached || typeof window === "undefined") return;
  listenersAttached = true;

  window.addEventListener("beforeinstallprompt", (event: Event) => {
    // Suppress Chrome's own mini-infobar so our CTA owns the flow.
    event.preventDefault();
    promptEvent = event as BeforeInstallPromptEvent;
    promptReceived = true;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    installedByPrompt = true;
    promptEvent = null;
    notify();
  });

  window.addEventListener("focus", notify);
  document.addEventListener("visibilitychange", notify);
  window.matchMedia("(display-mode: standalone)").addEventListener("change", notify);
}

attachInstallPromptListeners();
