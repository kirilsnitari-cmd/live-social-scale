/**
 * Per-community notification preferences.
 *
 * Explicit switches instead of one all-or-nothing subscription: important
 * changes and reminders are what people actually want, while "member went
 * live" is off by default because it is the one category that can turn a
 * community into noise.
 *
 * `member_live` stays in the database, enum and types, but is not shown: there
 * is no producer for `community_member_live` yet and a toggle that changes
 * nothing must never be visible.
 */
import { SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type TranslateFn } from "@/i18n";
import {
  defaultCommunityPrefs,
  useCommunityPrefs,
  useSetCommunityPrefs,
  type CommunityPrefs,
} from "@/lib/notifications";

const rows = (t: TranslateFn): { key: keyof CommunityPrefs; label: string; hint: string }[] => [
  {
    key: "important",
    label: t("communityNotificationsSheet.k1"),
    hint: t("communityNotificationsSheet.k2"),
  },
  {
    key: "event_reminders",
    label: t("communityNotificationsSheet.k3"),
    hint: t("communityNotificationsSheet.k4"),
  },
  {
    key: "new_events",
    label: t("communityNotificationsSheet.k5"),
    hint: t("communityNotificationsSheet.k6"),
  },
  {
    key: "announcements",
    label: t("communityNotificationsSheet.k7"),
    hint: t("communityNotificationsSheet.k8"),
  },
];

export function CommunityNotificationsSheet({ communityId }: { communityId: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const prefs = useCommunityPrefs(communityId, user?.id);
  const setPrefs = useSetCommunityPrefs(communityId, user?.id);
  const current = prefs.data ?? defaultCommunityPrefs;

  if (!user) return null;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="glass" className="w-full">
          <SlidersHorizontal className="size-4" aria-hidden />
          {t("ui.k46")}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="glass rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>{t("communityNotificationsSheet.k11")}</SheetTitle>
          <SheetDescription>{t("ui.k47")}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {rows(t).map((row) => (
            <label key={row.key} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium">{row.label}</span>
                <span className="block text-xs text-muted-foreground">{row.hint}</span>
              </span>
              <Switch
                checked={current[row.key]}
                onCheckedChange={(checked) =>
                  setPrefs.mutate({ [row.key]: checked } as Partial<CommunityPrefs>, {
                    onError: (error: Error) => toast.error(userMessage(error)),
                  })
                }
              />
            </label>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
