import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { safePath } from "@/lib/safe-path";
import { useEffect } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";

import { BrandMark } from "@/components/brand/BrandMark";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useAuth";
import { useI18n, type TranslateFn, translate, getLocale } from "@/i18n";
import { legalDocument } from "@/lib/legal-content";
import { markWelcomeSeen } from "@/lib/first-visit";
import { InstallCta } from "@/components/settings/InstallApp";


export const Route = createFileRoute("/welcome")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  head: () => ({
    meta: [
      { title: translate(getLocale(), "welcome.k1") },
      {
        name: "description",
        content: translate(getLocale(), "welcome.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "welcome.k1") },
      {
        property: "og:description",
        content: translate(getLocale(), "welcome.k3"),
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WelcomePage,
});

function WelcomePage() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { session, loading } = useSession();
  const { redirect } = Route.useSearch();
  const target = safePath(redirect);

  useEffect(() => {
    if (!loading && session) navigate({ to: target });
  }, [loading, session, navigate, target]);

  return (
    <div className="welcome-night relative mx-auto flex h-[100dvh] min-h-[36rem] w-full max-w-lg flex-col overflow-hidden px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="welcome-city" aria-hidden>
        <span className="welcome-route welcome-route-a" />
        <span className="welcome-route welcome-route-b" />
        <span className="welcome-coast" />
        <span className="welcome-point welcome-point-live" />
        <span className="welcome-point welcome-point-orange" />
        <span className="welcome-point welcome-point-violet" />
        <span className="welcome-point welcome-point-coral" />
        <span className="welcome-point welcome-point-small" />
      </div>

      <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center text-center">
        <div className="welcome-logo-float">
          <BrandMark className="size-24 sm:size-28" glow />
        </div>
        <p className="mt-3 font-display text-xl font-semibold text-night-foreground">LiveSocial</p>

        <section className="mt-8 max-w-sm">
          <h1 className="text-[2rem] leading-[1.08] font-bold sm:text-[2.25rem]">
            {t("welcome.heroTitle")}
          </h1>
          <p className="mx-auto mt-4 max-w-xs text-[0.95rem] leading-relaxed text-night-muted">
            {t("welcome.heroText")}
          </p>
        </section>

        <div className="mt-7 flex w-full flex-col gap-3">
        <Button
          variant="gradient"
          size="lg"
          className="welcome-primary-cta h-14 w-full text-base"
          onClick={() => {
            markWelcomeSeen();
            void navigate({ to: "/" });
          }}
        >
          {t("welcome.exploreCity")}
          <ArrowRight className="size-5" />
        </Button>
        <Button variant="glass" size="lg" className="h-13 w-full" asChild>
          <Link to="/auth" search={{ redirect: target, mode: "signup" }}>
            {t("welcome.createAccount")}
          </Link>
        </Button>
        <Link
          to="/auth"
          search={{ redirect: target }}
          className="py-1 text-center text-xs font-medium text-night-muted transition-colors hover:text-night-foreground"
        >
          {t("welcome.signInPrompt")}
        </Link>
      </div>
        <p className="mt-3 flex items-center justify-center gap-2 text-xs text-night-muted">
          <ShieldCheck className="size-4 text-soft-blue" aria-hidden />
          {t("welcome.reassurance")}
        </p>
      </main>

      <footer className="relative z-10 mt-2 shrink-0">
        <InstallCta variant="glass" size="sm" className="mx-auto flex border-transparent bg-transparent text-night-muted shadow-none" />
        <p className="mt-1 flex flex-wrap items-center justify-center gap-x-3 text-center text-[0.62rem] text-night-muted">
          <Link to="/privacy" className="text-social">
            {legalDocument("privacy", locale).title}
          </Link>
          <Link to="/terms" className="text-social">
            {legalDocument("terms", locale).title}
          </Link>
          <Link to="/community-guidelines" className="text-social">
            {legalDocument("guidelines", locale).title}
          </Link>
        </p>
      </footer>
    </div>
  );
}
