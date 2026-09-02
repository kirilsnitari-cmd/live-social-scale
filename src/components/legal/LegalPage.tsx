import { Link } from "@tanstack/react-router";
import { ArrowLeft, MapPin } from "lucide-react";

import { BrandLockup } from "@/components/brand/BrandMark";
import { useI18n } from "@/i18n";
import {
  LEGAL_LAST_UPDATED,
  legalDocument,
  type LegalDocKey,
} from "@/lib/legal-content";

const nav = {
  en: { back: "Back", home: "Open map", updated: "Last updated", related: "Also read" },
  ru: { back: "Назад", home: "Открыть карту", updated: "Обновлено", related: "Читайте также" },
} as const;

const related: Record<LegalDocKey, { to: string; en: string; ru: string }[]> = {
  privacy: [
    { to: "/terms", en: "Terms of Service", ru: "Условия использования" },
    { to: "/community-guidelines", en: "Community Guidelines", ru: "Правила сообщества" },
  ],
  terms: [
    { to: "/privacy", en: "Privacy Policy", ru: "Политика конфиденциальности" },
    { to: "/community-guidelines", en: "Community Guidelines", ru: "Правила сообщества" },
  ],
  guidelines: [
    { to: "/privacy", en: "Privacy Policy", ru: "Политика конфиденциальности" },
    { to: "/terms", en: "Terms of Service", ru: "Условия использования" },
  ],
};

/**
 * Public reading surface for legal documents: narrow column, tonal separation,
 * one floating header. No bottom nav — these pages are reachable while signed out.
 */
export function LegalPage({ doc }: { doc: LegalDocKey }) {
  const { locale } = useI18n();
  const content = legalDocument(doc, locale);
  const labels = nav[locale] ?? nav.en;

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col">
      <header className="sticky top-0 z-40 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="surface-float flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5">
          <Link
            to="/"
            aria-label={labels.back}
            className="grid size-8 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Link>
          <BrandLockup className="min-w-0 flex-1" />
        </div>
      </header>

      <main className="flex-1 px-5 pb-16">
        <h1 className="font-display mt-2 text-[1.6rem] leading-tight font-semibold tracking-tight">
          {content.title}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {labels.updated}: {LEGAL_LAST_UPDATED[locale] ?? LEGAL_LAST_UPDATED.en}
        </p>
        <p className="mt-4 text-[0.95rem] leading-relaxed text-muted-foreground">{content.intro}</p>

        <div className="mt-8 space-y-8">
          {content.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-base font-semibold tracking-tight">{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p
                  key={paragraph}
                  className="mt-3 text-[0.95rem] leading-relaxed text-muted-foreground"
                >
                  {paragraph}
                </p>
              ))}
              {section.bullets ? (
                <ul className="mt-3 space-y-2">
                  {section.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="relative pl-4 text-[0.95rem] leading-relaxed text-muted-foreground before:absolute before:top-[0.6em] before:left-0 before:size-1.5 before:rounded-full before:bg-social/60"
                    >
                      {bullet}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>

        <nav className="mt-12 border-t border-border/60 pt-6">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {labels.related}
          </p>
          <ul className="mt-3 space-y-2">
            {related[doc].map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="text-sm font-medium text-social hover:underline">
                  {locale === "ru" ? item.ru : item.en}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <MapPin className="size-4 text-social" aria-hidden />
            {labels.home}
          </Link>
        </nav>
      </main>
    </div>
  );
}
