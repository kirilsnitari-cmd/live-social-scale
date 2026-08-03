import { CalendarPlus, Share2, Users } from "lucide-react";
import { toast } from "sonner";

import { openCreate } from "@/components/create/create-store";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

/**
 * Shown when the active city has no activity yet. An empty city must feel like
 * an opportunity, not a broken screen — so it always offers the founder actions.
 */
export function EmptyCityState({ cityName, compact }: { cityName?: string; compact?: boolean }) {
  const { t } = useI18n();
  const city = cityName?.trim() || t("city.unknownCity");

  async function invite() {
    const url = typeof window === "undefined" ? "" : window.location.origin;
    const text = `${t("city.inviteText", { city })} ${url}`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: t("common.appName"), text, url });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast.success(t("city.inviteCopied"));
    } catch {
      // User dismissed the share sheet — nothing to report.
    }
  }

  return (
    <div className="glass space-y-4 rounded-3xl p-5 text-center">
      <div>
        <p className="text-lg font-semibold">
          {compact ? t("city.emptyListTitle") : t("city.emptyTitle", { city })}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {compact ? t("city.emptyListBody") : t("city.emptyLead")}
        </p>
        {compact ? null : (
          <p className="mt-1 text-sm text-muted-foreground">{t("city.emptyBody")}</p>
        )}
      </div>

      <div className="space-y-2">
        <Button variant="live" className="w-full gap-2" onClick={() => openCreate("event")}>
          <CalendarPlus className="size-4" aria-hidden />
          {t("city.createEvent")}
        </Button>
        <Button variant="glass" className="w-full gap-2" onClick={() => openCreate("community")}>
          <Users className="size-4" aria-hidden />
          {t("city.createCommunity")}
        </Button>
        <Button variant="ghost" className="w-full gap-2 text-muted-foreground" onClick={invite}>
          <Share2 className="size-4" aria-hidden />
          {t("city.inviteFriends")}
        </Button>
      </div>
    </div>
  );
}
