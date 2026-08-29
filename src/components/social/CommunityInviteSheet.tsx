/**
 * Invite people — the credential half of sharing.
 *
 * "Share community" hands out `/c/<slug>`, which never grants membership.
 * "Invite people" hands out `/invite/community/<token>`, which does. Both live
 * next to each other on purpose, with distinct labels, so a manager can never
 * confuse a public page link with an invitation.
 */
import { useEffect, useState } from "react";
import { Copy, QrCode, RefreshCw, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  useCommunityInvite,
  useCreateCommunityInvite,
  useRevokeCommunityInvite,
} from "@/lib/community-invites";
import { communityInviteUrl } from "@/lib/share";
import { useI18n } from "@/i18n";

export function CommunityInviteSheet({
  communityId,
  communityName,
}: {
  communityId: string;
  communityName: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  const invite = useCommunityInvite(communityId, open);
  const create = useCreateCommunityInvite(communityId);
  const revoke = useRevokeCommunityInvite(communityId);

  const url = invite.data ? communityInviteUrl(invite.data.token) : null;

  // The QR encoder is loaded on demand and re-rendered whenever the token
  // changes, so a revoked token can never stay encoded in a visible code.
  useEffect(() => {
    if (!showQr || !url) return;
    let cancelled = false;
    void import("qrcode").then(async (mod) => {
      const png = await mod.toDataURL(url, {
        width: 640,
        margin: 1,
        color: { dark: "#0B0B0F", light: "#FFFFFF" },
      });
      if (!cancelled) setQr(png);
    });
    return () => {
      cancelled = true;
    };
  }, [showQr, url]);

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("access.inviteCopied"));
    } catch {
      toast.error(t("access.failed"));
    }
  };

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="glass" className="w-full">
          <UserPlus className="size-4" aria-hidden />
          {t("access.inviteTitle")}
        </Button>
      </DrawerTrigger>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <DrawerHeader className="px-0 text-left">
          <DrawerTitle className="text-base">{t("access.inviteTitle")}</DrawerTitle>
          <DrawerDescription>{t("access.inviteHint")}</DrawerDescription>
        </DrawerHeader>

        <div className="space-y-3 pb-2">
          {url ? (
            <>
              <p className="text-xs break-all text-muted-foreground">{url}</p>
              <Button variant="social" className="w-full" onClick={() => void copy()}>
                <Copy className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{t("access.inviteCopy")}</span>
              </Button>
              <Button
                variant="glass"
                className="w-full"
                onClick={() => setShowQr((value) => !value)}
              >
                <QrCode className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{t("access.inviteQr")}</span>
              </Button>
              {showQr ? (
                <div className="flex flex-col items-center gap-2">
                  {qr ? (
                    <img
                      src={qr}
                      alt={t("access.inviteQrAlt", { name: communityName })}
                      className="size-52 rounded-2xl bg-white p-2"
                    />
                  ) : (
                    <div className="size-52 animate-pulse rounded-2xl bg-muted" aria-hidden />
                  )}
                </div>
              ) : null}
              <div className="flex gap-2">
                <Button
                  variant="glass"
                  className="min-w-0 flex-1"
                  disabled={create.isPending}
                  onClick={() =>
                    create.mutate(undefined, {
                      onSuccess: () => setQr(null),
                      onError: () => toast.error(t("access.failed")),
                    })
                  }
                >
                  <RefreshCw className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{t("access.inviteRegenerate")}</span>
                </Button>
                <Button
                  variant="outline"
                  className="text-destructive border-destructive/40 min-w-0 flex-1"
                  disabled={revoke.isPending}
                  onClick={() =>
                    revoke.mutate(undefined, {
                      onSuccess: () => {
                        setQr(null);
                        setShowQr(false);
                        toast.success(t("access.inviteRevoked"));
                      },
                      onError: () => toast.error(t("access.failed")),
                    })
                  }
                >
                  <X className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{t("access.inviteRevoke")}</span>
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {invite.isLoading ? "…" : t("access.inviteNone")}
              </p>
              <Button
                variant="social"
                className="w-full"
                disabled={create.isPending}
                onClick={() =>
                  create.mutate(undefined, { onError: () => toast.error(t("access.failed")) })
                }
              >
                <UserPlus className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{t("access.inviteCreate")}</span>
              </Button>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
