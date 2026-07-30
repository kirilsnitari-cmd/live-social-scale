import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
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
import { supabase } from "@/integrations/supabase/client";
import { useCoreRealtime } from "@/lib/objects";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="glass max-w-sm rounded-3xl p-8 text-center">
        <h1 className="text-gradient-live text-6xl font-bold">404</h1>
        <h2 className="mt-4 text-lg font-semibold">Страница не найдена</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Похоже, этот экран ещё не создан или был перемещён.
        </p>
        <Link
          to="/"
          className="bg-gradient-live glow-live mt-6 inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold text-live-foreground"
        >
          На карту
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="glass max-w-sm rounded-3xl p-8 text-center">
        <h1 className="text-lg font-semibold">Экран не загрузился</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Что-то пошло не так. Попробуйте обновить или вернуться на карту.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="bg-gradient-live glow-live inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold text-live-foreground"
          >
            Повторить
          </button>
          <a
            href="/"
            className="glass inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold"
          >
            На карту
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
      { title: "Live Social" },
      {
        name: "description",
        content:
          "Live Social — платформа живых намерений: находите сообщества, места и активности рядом на интерактивной карте.",
      },
      { name: "theme-color", content: "#0B0B0F" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Live Social" },
      { property: "og:site_name", content: "Live Social" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Sora:wght@500;600;700&display=swap",
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/icon-192.png" },
      { rel: "icon", href: "/favicon-brand.ico", sizes: "any" },
      { rel: "icon", type: "image/png", href: "/icons/icon-192.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  return (
    <QueryClientProvider client={queryClient}>
      <RootApp />
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}

/** Lives inside the provider so realtime invalidation can reach the query cache. */
function RootApp() {
  const router = useRouter();
  const queryClient = useQueryClient();
  useCoreRealtime();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      else queryClient.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient, router]);

  // Required: nested routes render here. Removing <Outlet /> breaks all child routes.
  return <Outlet />;
}
