import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { safePath } from "@/lib/safe-path";
import { useEffect } from "react";
import { ArrowRight, Handshake, Radio, ShieldCheck, Sparkles, Users } from "lucide-react";

import { BrandLockup } from "@/components/brand/BrandMark";
import { DemoMap } from "@/components/welcome/DemoMap";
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
    ],
  }),
  component: WelcomePage,
});

const highlights = (t: TranslateFn) => [
  {
    icon: Radio,
    accent: "live" as const,
    title: t("welcome.k4"),
    text: t("welcome.k5"),
  },
  {
    icon: Users,
    accent: "social" as const,
    title: t("demoMap.k2"),
    text: t("welcome.k7"),
  },
  {
    icon: Handshake,
    accent: "live" as const,
    title: t("welcome.k8"),
    text: t("welcome.k9"),
  },
];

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
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between">
        <BrandLockup size="lg" />
        <Link
          to="/auth"
          search={{ redirect: target }}
          className="text-xs font-medium text-muted-foreground"
        >
          {t("ui.k1")}
        </Link>
      </header>

      <section className="mt-6">
        <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 text-live" aria-hidden />
          {t("ui.k2")}
        </span>
        <h1 className="mt-4 text-[2rem] leading-[1.1] font-bold">
          {t("ui.k3")} <span className="text-gradient-live">{t("welcome.k10")}</span> {t("ui.k4")}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">{t("ui.k5")}</p>
      </section>

      <div className="mt-5">
        <DemoMap />
        <p className="mt-2 text-center text-[0.7rem] text-muted-foreground">{t("ui.k6")}</p>
      </div>

      {/* Above-the-fold actions — Explore must be reachable without scrolling. */}
      <div className="mt-5 flex flex-col gap-2.5">
        <Button
          variant="live"
          size="lg"
          className="w-full"
          onClick={() => {
            markWelcomeSeen();
            void navigate({ to: "/" });
          }}
        >
          {t("welcome.exploreCta")}
          <ArrowRight className="size-4" />
        </Button>
        <InstallCta className="w-full" />
        <Link
          to="/auth"
          search={{ redirect: target }}
          className="text-center text-xs font-medium text-muted-foreground"
        >
          {t("welcome.signInPrompt")}
        </Link>
      </div>
      {/* Concise highlight rows — a consumer app, not a feature-card landing page. */}
      <section className="mt-6 divide-y divide-border">
        {highlights(t).map((item) => (
          <div key={item.title} className="flex items-start gap-3 py-3">
            <item.icon
              className={`mt-0.5 size-4 shrink-0 ${
                item.accent === "live" ? "text-live" : "text-social"
              }`}
              aria-hidden
            />
            <p className="text-sm">
              <span className="font-semibold">{item.title}</span>
              <span className="text-muted-foreground"> — {item.text}</span>
            </p>
          </div>
        ))}
      </section>

      <div className="mt-6 flex flex-col gap-3">
        <p className="flex items-center justify-center gap-1.5 text-center text-[0.7rem] text-muted-foreground">
          <ShieldCheck className="size-3.5" aria-hidden />
          {t("ui.k9")}
        </p>
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[0.7rem] text-muted-foreground">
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
      </div>
      </div>
    </div>
  );
}
