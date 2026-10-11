/**
 * ONE share control for a community.
 *
 * Sharing a link and showing a QR are the same intent — "let someone else in" —
 * so they must not occupy two separate header buttons. The menu keeps the
 * header to a single icon and hides the QR behind an explicit choice.
 */
import { useState } from "react";
import { QrCode, Share2, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CommunityQRSheet } from "@/components/social/CommunityQRSheet";
import { useI18n } from "@/i18n";
import { shareCommunity, type ShareableCommunity } from "@/lib/share";
import { scheduleLink } from "@/lib/community-schedule-links";
import { communityShareUrl } from "@/lib/share";
import { toast } from "sonner";

export function CommunityShareMenu({ community }: { community: ShareableCommunity }) {
  const { t } = useI18n();
  const [qrOpen, setQrOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="glass" size="icon" aria-label={t("shareCommunity.action")}>
            <Share2 className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="glass">
          <DropdownMenuItem
            onSelect={async () => {
              const url = scheduleLink(communityShareUrl(community));
              try {
                if (navigator.share) {
                  try {
                    await navigator.share({
                      title: t("schedule.shareTitle", { name: community.name }),
                      url,
                    });
                    return;
                  } catch (error) {
                    if (error instanceof Error && error.name === "AbortError") return;
                  }
                }
                await navigator.clipboard.writeText(url);
                toast.success(t("schedule.copied"));
              } catch {
                toast.error(t("schedule.shareFailed"));
              }
            }}
          >
            {t("schedule.share")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void shareCommunity(community, t)}>
            <Link2 className="size-4" aria-hidden />
            {t("shareCommunity.link")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setQrOpen(true)}>
            <QrCode className="size-4" aria-hidden />
            {t("shareCommunity.qr")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CommunityQRSheet community={community} open={qrOpen} onOpenChange={setQrOpen} />
    </>
  );
}
