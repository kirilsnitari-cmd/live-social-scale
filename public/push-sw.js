/**
 * LiveSocial Web Push handlers.
 *
 * Imported by the generated service worker (see vite.config.ts workbox
 * importScripts) so caching stays fully generated and push stays reviewable.
 */

/**
 * Cache version + cleanup.
 *
 * Bump CACHE_VERSION whenever the caching shape changes. On activate the worker
 * deletes every LiveSocial cache that is not in the current allowlist (including
 * app-shell caches left by older releases), then claims open clients so an
 * installed home-screen app can never keep rendering a stale shell.
 */
const CACHE_VERSION = "v2";
const CURRENT_CACHES = new Set([`ls-html-${CACHE_VERSION}`, `ls-brand-assets-${CACHE_VERSION}`]);
// Only LiveSocial-owned caches are touched; workbox precaching cleans up its own
// versioned buckets, and third-party caches on this origin are left alone.
const OWNED_PREFIXES = ["ls-", "livesocial", "app-shell", "html-cache", "static-assets"];

async function purgeObsoleteCaches() {
  const names = await caches.keys();
  const obsolete = names.filter(
    (name) =>
      !CURRENT_CACHES.has(name) && OWNED_PREFIXES.some((prefix) => name.startsWith(prefix)),
  );
  await Promise.allSettled(obsolete.map((name) => caches.delete(name)));
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await purgeObsoleteCaches();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  // The page asks a freshly installed worker to take over immediately.
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const title = typeof payload.title === "string" ? payload.title : "LiveSocial";
  const body = typeof payload.body === "string" ? payload.body : "";
  // Only same-origin app paths are ever opened from a notification.
  const path = typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192-v4.png",
      badge: "/icons/notification-badge-v4.png",
      tag: typeof payload.tag === "string" ? payload.tag : undefined,
      data: { path },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const path = typeof data.path === "string" && data.path.startsWith("/") ? data.path : "/";
  const target = new URL(path, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clientList) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
            } catch {
              /* focus alone is enough */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
