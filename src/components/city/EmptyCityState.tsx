import { Plus } from "lucide-react";

import { openCreate } from "@/components/create/create-store";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

/**
 * The one calm empty state for a quiet city. It never stacks with another empty
 * card and never duplicates the central "+" with a row of creation buttons —
 * its single CTA simply opens the canonical create sheet.
 */
export function EmptyCityState({ cityName, compact }: { cityName?: string; compact?: boolean }) {
  const { t } = useI18n();
  const city = cityName?.trim();

  return (
    <div className="glass space-y-3 rounded-3xl p-5 text-center">
      <p className="text-base font-semibold">
        {city ? t("city.quietTitle", { city }) : t("city.emptyListTitle")}
      </p>
      <p className="text-sm text-muted-foreground">{t("city.quietBody")}</p>
      {compact ? null : (
        <Button variant="glass" size="sm" className="gap-2" onClick={() => openCreate("menu")}>
          <Plus className="size-4" aria-hidden />
          {t("city.createFirst")}
        </Button>
      )}
    </div>
  );
}
