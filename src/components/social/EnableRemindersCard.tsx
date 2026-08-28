/**
 * Contextual push prompt.
 *
 * Rendered only after a meaningful action (the first RSVP "Going"), never on
 * load, signup, map or community pages. The browser prompt itself opens only
 * when the user taps "Включить напоминания". Declining never blocks anything:
 * every notification still lands in the in-app Notification Center.
 */
import { useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { markPushAsked, requestPushPermission, shouldOfferPush } from "@/lib/push";
import { cn } from "@/lib/utils";

export function EnableRemindersCard({ className }: { className?: string }) {
  const [visible, setVisible] = useState(() => shouldOfferPush());
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  return (
    <div className={cn("glass space-y-2 rounded-2xl p-3", className)}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <BellRing className="text-live size-4" aria-hidden />
        Не пропустите событие
      </p>
      <p className="text-xs text-muted-foreground">
        Live Social напомнит перед началом и предупредит, если организатор изменит время или место.
      </p>
      <div className="flex gap-2">
        <Button
          variant="live"
          size="sm"
          className="flex-1"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const result = await requestPushPermission();
            setBusy(false);
            setVisible(false);
            if (result === "granted") toast.success("Напоминания включены");
            else if (result === "unsupported")
              toast.info(
                "Здесь системные уведомления недоступны — напоминания придут в приложении",
              );
            else toast.info("Напоминания останутся внутри приложения");
          }}
        >
          Включить напоминания
        </Button>
        <Button
          variant="glass"
          size="sm"
          onClick={() => {
            markPushAsked();
            setVisible(false);
          }}
        >
          Не сейчас
        </Button>
      </div>
    </div>
  );
}
