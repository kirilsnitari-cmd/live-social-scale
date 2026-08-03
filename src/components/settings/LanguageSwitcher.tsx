import { Languages } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n, LOCALES, type Locale } from "@/i18n";
import { cn } from "@/lib/utils";

const labels: Record<Locale, string> = { en: "EN", ru: "RU" };

/** Compact locale toggle — used in the profile screen and the auth screens. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      className={cn("glass inline-flex items-center gap-1 rounded-2xl p-1", className)}
      role="group"
      aria-label={t("common.language")}
    >
      <Languages className="ml-1.5 size-3.5 text-muted-foreground" aria-hidden />
      {LOCALES.map((option) => (
        <Button
          key={option}
          type="button"
          size="sm"
          variant={locale === option ? "social" : "ghost"}
          className="h-8 rounded-xl px-3 text-xs font-semibold"
          aria-pressed={locale === option}
          onClick={() => setLocale(option)}
        >
          {labels[option]}
        </Button>
      ))}
    </div>
  );
}
