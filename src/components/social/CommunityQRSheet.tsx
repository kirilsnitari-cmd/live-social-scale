/**
 * QR invite for a community — the offline half of sharing.
 *
 * Communities are found in real life (a poster, a table, a phone screen at a
 * meetup), so the canonical `/c/<slug>` link also has to travel as a QR code.
 * The code is generated in the browser from the same URL builder every Share
 * control uses, so a link and its QR can never point at different pages.
 */
import { useEffect, useState } from "react";
import { QrCode } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { communityShareUrl, type ShareableCommunity } from "@/lib/share";
import { useI18n } from "@/i18n";

export function CommunityQRSheet({ community }: { community: ShareableCommunity }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const url = communityShareUrl(community);

  useEffect(() => {
    if (!open || dataUrl) return;
    let cancelled = false;
    // Loaded on demand: the QR encoder never ships in the initial bundle.
    void import("qrcode").then(async (mod) => {
      const png = await mod.toDataURL(url, {
        width: 640,
        margin: 1,
        color: { dark: "#0B0B0F", light: "#FFFFFF" },
      });
      if (!cancelled) setDataUrl(png);
    });
    return () => {
      cancelled = true;
    };
  }, [open, dataUrl, url]);

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="glass" size="icon" aria-label={t("communityQRSheet.k1")}>
          <QrCode className="size-4" aria-hidden />
        </Button>
      </DrawerTrigger>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <DrawerHeader className="px-0 text-left">
          <DrawerTitle className="text-base">{community.name}</DrawerTitle>
          <DrawerDescription>
            Покажите код — он открывает страницу сообщества без установки приложения
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col items-center gap-3 pb-2">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={t("communityQRSheet.k2", { name: community.name })}
              className="size-56 rounded-2xl bg-white p-2"
            />
          ) : (
            <div className="size-56 animate-pulse rounded-2xl bg-muted" aria-hidden />
          )}
          <p className="text-center text-xs break-all text-muted-foreground">{url}</p>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
