/**
 * Single registrar for the generated installability service worker.
 *
 * Never registers in dev, inside an iframe, in any Lovable preview host, or when
 * `?sw=off` is present — in those contexts any existing `/sw.js` registration is
 * removed instead, so preview never serves stale HTML or deleted chunks.
 *
 * In production the registrar also owns the update flow: it checks for a new
 * worker on load, on tab focus and hourly, tells a waiting worker to take over,
 * and reloads exactly once when the new worker takes control. That guarantees an
 * installed home-screen app never keeps showing a previously cached app shell.
 */
const SW_URL = "/sw.js";
// Paths that earlier releases may have registered a worker at. They are always
// unregistered so no legacy cache-first shell can outlive this release.
const LEGACY_SW_URLS = ["/service-worker.js"];
const UPDATE_INTERVAL_MS = 60 * 60 * 1000;

function isRefusedContext(): boolean {
  if (!import.meta.env.PROD) return true;
  if (window.self !== window.top) return true;
  if (new URL(window.location.href).searchParams.get("sw") === "off") return true;
  const host = window.location.hostname;
  if (host.startsWith("id-preview--") || host.startsWith("preview--")) return true;
  const previewRoots = ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"];
  return previewRoots.some((root) => host === root || host.endsWith(`.${root}`));
}

function scriptUrlOf(registration: ServiceWorkerRegistration): string {
  return (
    registration.active?.scriptURL ??
    registration.waiting?.scriptURL ??
    registration.installing?.scriptURL ??
    ""
  );
}

async function unregisterMatching(urls: string[]): Promise<void> {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.allSettled(
    registrations
      .filter((registration) => urls.some((url) => scriptUrlOf(registration).endsWith(url)))
      .map((registration) => registration.unregister()),
  );
}

function activateWaiting(registration: ServiceWorkerRegistration): void {
  // The generated worker already calls skipWaiting(); this covers the case where
  // an update installed while an older worker was still controlling the page.
  registration.waiting?.postMessage({ type: "SKIP_WAITING" });
}

function watchForUpdates(registration: ServiceWorkerRegistration): void {
  activateWaiting(registration);

  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    if (!installing) return;
    installing.addEventListener("statechange", () => {
      if (installing.state === "installed") activateWaiting(registration);
    });
  });

  const checkForUpdate = () => {
    void registration.update().catch(() => {
      // Offline or throttled checks must never surface to the user.
    });
  };

  window.setInterval(checkForUpdate, UPDATE_INTERVAL_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdate();
  });
  checkForUpdate();
}

export function registerServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  if (isRefusedContext()) {
    void unregisterMatching([SW_URL, ...LEGACY_SW_URLS]);
    return;
  }

  void unregisterMatching(LEGACY_SW_URLS);

  // A newly activated worker taking control means the deployed assets changed:
  // reload once so the running app is never older than what is deployed.
  let reloading = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });

  void navigator.serviceWorker
    .register(SW_URL, { scope: "/", updateViaCache: "none" })
    .then((registration) => {
      watchForUpdates(registration);
    })
    .catch(() => {
      // Installability is best-effort; a failed registration must never break the app.
    });
}
