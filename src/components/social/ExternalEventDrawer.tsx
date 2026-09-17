import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { ExternalEventDetails } from "@/components/social/ExternalEventDetails";
import type { ExternalEvent } from "@/lib/external-events";
import { useI18n } from "@/i18n";

export function ExternalEventDrawer({
  event,
  onOpenChange,
}: {
  event: ExternalEvent | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <Drawer open={Boolean(event)} onOpenChange={onOpenChange}>
      <DrawerContent className="surface-float mx-auto h-[62dvh] max-h-[42rem] min-h-[26rem] w-full max-w-lg overflow-hidden rounded-t-[2rem] border-border px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <DrawerTitle className="sr-only">{event?.title ?? t("external.badge")}</DrawerTitle>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain pt-2 pb-2">
          {event ? <ExternalEventDetails event={event} /> : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}