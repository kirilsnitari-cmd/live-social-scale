import { useCallback, useEffect, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { getLocale, useI18n } from "@/i18n";
import {
  createPushSubscription,
  currentPushSubscription,
  pushCapability,
  removePushSubscription,
  type PhonePushStatus,
} from "@/lib/push";
import {
  forgetPushSubscription,
  getVapidPublicKey,
  savePushSubscription,
} from "@/lib/push.functions";
import { toast } from "sonner";

/**
 * Settings row: phone notifications for THIS device.
 *
 * Purely an extra delivery channel — the in-app Notification Center keeps
 * working identically whether this is on or off.
 */
export function PhonePushSection() {
  const { t } = useI18n();
  const readKey = useServerFn(getVapidPublicKey);
  const save = useServerFn(savePushSubscription);
  const forget = useServerFn(forgetPushSubscription);

  const [status, setStatus] = useState<PhonePushStatus>("disabled");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const capability = pushCapability();
      if (capability !== "ok") {
        if (alive) setStatus(capability === "needs-install" ? "needs-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (alive) setStatus("blocked");
        return;
      }
      const existing = await pushSubscriptionPayload();
      if (alive) setStatus(existing ? "enabled" : "disabled");
      if (!existing) return;
      // Re-claim this device for the signed-in account. After a same-device
      // account switch the row may still belong to the previous account, and
      // logout cleanup is best effort only.
      try {
        await save({
          data: {
            ...existing,
            locale: getLocale(),
            userAgent: navigator.userAgent.slice(0, 300),
          },
        });
      } catch {
        // Delivery already works for whoever owns the row; nothing to show.
      }
    })();
    return () => {
      alive = false;
    };
  }, [save]);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const config = await readKey({});
      if (!config.key) {
        toast.error(t("phonePush.unavailable"));
        return;
      }
      const result = await createPushSubscription(config.key);
      if (result.status !== "enabled") {
        setStatus(result.status);
        if (result.status === "blocked") toast.error(t("phonePush.blockedToast"));
        return;
      }
      await save({
        data: {
          ...result.payload,
          locale: getLocale(),
          userAgent: navigator.userAgent.slice(0, 300),
        },
      });
      setStatus("enabled");
      toast.success(t("phonePush.enabledToast"));
    } catch {
      toast.error(t("common.somethingWrong"));
    } finally {
      setBusy(false);
    }
  }, [readKey, save, t]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const endpoint = await removePushSubscription();
      if (endpoint) await forget({ data: { endpoint } });
      setStatus("disabled");
    } catch {
      toast.error(t("common.somethingWrong"));
    } finally {
      setBusy(false);
    }
  }, [forget, t]);

  if (status === "unsupported") return null;

  const hint =
    status === "enabled"
      ? t("phonePush.on")
      : status === "blocked"
        ? t("phonePush.blocked")
        : status === "needs-install"
          ? t("phonePush.needsInstall")
          : t("phonePush.off");

  return (
    <GlassCard className="flex items-center justify-between gap-3">
      <p className="min-w-0 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <BellRing className="text-social size-4 shrink-0" aria-hidden />
          {t("phonePush.title")}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
      </p>
      {status === "blocked" || status === "needs-install" ? null : (
        <Button
          variant={status === "enabled" ? "outline" : "live"}
          size="sm"
          disabled={busy}
          onClick={() => void (status === "enabled" ? disable() : enable())}
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {status === "enabled" ? t("phonePush.turnOff") : t("phonePush.turnOn")}
        </Button>
      )}
    </GlassCard>
  );
}
