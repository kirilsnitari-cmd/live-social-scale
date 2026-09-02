import { Sparkles } from "lucide-react";

import { openCreate } from "@/components/create/create-store";
import { useI18n } from "@/i18n";

/**
 * The one calm empty state for a quiet city. It is deliberately small and
 * emotional rather than a full-width system panel: the map (or the feed) stays
 * the screen, and its single CTA opens the canonical create sheet.
 */
export function EmptyCityState({ cityName, compact }: { cityName?: string; compact?: boolean }) {
  const { t } = useI18n();
  const city = cityName?.trim();

  return (
    <div className="glass mx-auto max-w-[17rem] rounded-3xl px-4 py-3.5 text-center">
      <span
        className="bg-gradient-live glow-brand mx-auto mb-2 grid size-9 place-items-center rounded-2xl"
        aria-hidden
      >
        <Sparkles className="text-live-foreground size-4" />
      </span>
      <p className="text-sm font-semibold">{t("city.quietNowTitle")}</p>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">
        {city ? t("city.quietNowBody", { city }) : t("city.quietNowBodyGeneric")}
      </p>
      {compact ? null : (
        <button
          type="button"
          onClick={() => openCreate("menu")}
          className="text-violet mt-2 text-xs font-semibold"
        >
          {t("city.startSomething")}
        </button>
      )}
    </div>
  );
}
