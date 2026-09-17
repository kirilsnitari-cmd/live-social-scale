// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    mcpPlugin(),
    // Minimal installability service worker. Generated (never hand-written), never
    // active in dev/preview — registration is gated in src/lib/pwa.ts.
    VitePWA({
      strategies: "generateSW",
      registerType: "autoUpdate",
      injectRegister: null,
      filename: "sw.js",
      devOptions: { enabled: false },
      manifest: false,
      outDir: "dist/client",
      workbox: {
        // Web Push handlers live in a plain script the generated worker imports,
        // so the worker itself stays generated (never hand-edited).
        importScripts: ["/push-sw.js"],
        // Only same-origin hashed build assets get precached.
        globDirectory: "dist/client",
        globPatterns: ["assets/**/*.{js,css,woff2}"],
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // HTML navigations: always network-first, never stale app shell.
            urlPattern: ({ request }: { request: Request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "ls-html-v2",
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }) =>
              sameOrigin && /^\/(icons|og)\//.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "ls-brand-assets-v2",
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // mapbox-gl ships a CJS bundle — pre-bundle it so the default export resolves.
    optimizeDeps: { include: ["mapbox-gl/esm"] },
  },
});
