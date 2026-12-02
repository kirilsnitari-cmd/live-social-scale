import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { SocialActivityPeek } from "@/components/social/SocialActivityPeek";
import { TenantThemeProvider } from "@/components/tenant/TenantThemeProvider";
import { LocationConsentDialog } from "@/lib/location-consent";
import { registerServiceWorker } from "@/lib/pwa";
import { captureReferralFromUrl, claimStoredReferral } from "@/lib/referral";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, translate, getLocale } from "@/i18n";

function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="glass max-w-sm rounded-3xl p-8 text-center">
        <h1 className="text-gradient-live text-6xl font-bold">404</h1>
        <h2 className="mt-4 text-lg font-semibold">{t("root.k2")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("ui.k37")}</p>
        <Link
          to="/"
          className="bg-gradient-live glow-live mt-6 inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold text-live-foreground"
        >
          {t("ui.k38")}
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const { t } = useI18n();
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="glass max-w-sm rounded-3xl p-8 text-center">
        <h1 className="text-lg font-semibold">{t("root.k3")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("ui.k39")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="bg-gradient-live glow-live inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold text-live-foreground"
          >
            {t("ui.k40")}
          </button>
          <a
            href="/"
            className="glass inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold"
          >
            {t("ui.k38")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1",
      },
      { title: "LiveSocial" },
      {
        name: "description",
        content: translate(getLocale(), "root.k1"),
      },
      { name: "theme-color", content: "#11152E" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "LiveSocial" },
      { property: "og:site_name", content: "LiveSocial" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap",
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/icons/apple-touch-icon-v4.png" },
      { rel: "icon", href: "/favicon.ico?v=3", sizes: "any" },
      { rel: "icon", type: "image/png", sizes: "64x64", href: "/favicon.png?v=3" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icons/icon-192-v4.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <HeadContent />
        {/* Capture Chrome's install prompt before app modules load; adopted by src/lib/install-prompt.ts */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__lsInstallPrompt=e;window.dispatchEvent(new Event('ls:installpromptready'));});window.addEventListener('appinstalled',function(){window.__lsInstallPrompt=null;window.__lsAppInstalled=true;});",
          }}
        />
      </head>
      <body>
        <div className="app-launch-handoff" aria-hidden="true">
          <span className="app-launch-handoff__glow" />
          <img
            src="/brand/livesocial-mark-minimal.png"
            alt=""
            width="112"
            height="112"
          />
        </div>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { t } = useI18n();
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  // Installability service worker (production only; guarded inside).
  useEffect(() => {
    registerServiceWorker();
  }, []);

  // Referral attribution: remember `?ref=` before auth, attach it after sign-in.
  useEffect(() => {
    captureReferralFromUrl();
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void claimStoredReferral();
    });
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void claimStoredReferral();
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      else queryClient.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient, router]);

  return (
    <QueryClientProvider client={queryClient}>
      <TenantThemeProvider>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        {/* Contextual explanation shown before the first browser location prompt. */}
        <LocationConsentDialog />
        {/* One session-level contextual surface for incoming Hi / meeting activity. */}
        <SocialActivityPeek />
        <Toaster position="top-center" />
      </TenantThemeProvider>
    </QueryClientProvider>
  );
}
