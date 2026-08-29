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
    <div className="glass space-y-1.5 rounded-2xl px-4 py-3 text-center">
      <p className="text-sm font-semibold">
        {city ? t("city.quietTitle", { city }) : t("city.emptyListTitle")}
      </p>
      <p className="text-xs text-muted-foreground">{t("city.quietBody")}</p>
      {compact ? null : (
        <Button
          variant="ghost"
          size="sm"
          className="text-primary h-8 gap-1.5 px-2 text-xs"
          onClick={() => openCreate("menu")}
        >
          <Plus className="size-3.5" aria-hidden />
          {t("city.createFirst")}
        </Button>
      )}
    </div>
  );
}
