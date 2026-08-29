/**
 * Single registrar for the generated installability service worker.
 *
 * Never registers in dev, inside an iframe, in any Lovable preview host, or when
 * `?sw=off` is present — in those contexts any existing `/sw.js` registration is
 * removed instead, so preview never serves stale HTML or deleted chunks.
 */
const SW_URL = "/sw.js";

function isRefusedContext(): boolean {
  if (!import.meta.env.PROD) return true;
  if (window.self !== window.top) return true;
  if (new URL(window.location.href).searchParams.has("sw")) {
    if (new URL(window.location.href).searchParams.get("sw") === "off") return true;
  }
  const host = window.location.hostname;
  if (host.startsWith("id-preview--") || host.startsWith("preview--")) return true;
  const previewRoots = ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"];
  return previewRoots.some((root) => host === root || host.endsWith(`.${root}`));
}

async function unregisterAppServiceWorker(): Promise<void> {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.allSettled(
    registrations
      .filter((registration) => {
        const scriptUrl =
          registration.active?.scriptURL ??
          registration.waiting?.scriptURL ??
          registration.installing?.scriptURL ??
          "";
        return scriptUrl.endsWith(SW_URL);
      })
      .map((registration) => registration.unregister()),
  );
}

export function registerServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  if (isRefusedContext()) {
    void unregisterAppServiceWorker();
    return;
  }

  void navigator.serviceWorker.register(SW_URL, { scope: "/" }).catch(() => {
    // Installability is best-effort; a failed registration must never break the app.
  });
}
