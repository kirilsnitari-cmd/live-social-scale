import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/brand/BrandMark";
import { CommunitySchedule } from "./CommunitySchedule";
import { useI18n } from "@/i18n";
import { useAuth } from "@/hooks/useAuth";
import { useRealtimeCommunity } from "@/lib/realtime";
import type { PublicCommunityCard } from "@/lib/community-share.functions";

export function CommunitySchedulePage({ community }: { community: PublicCommunityCard }) {
  const { t } = useI18n();
  const { user } = useAuth();
  useRealtimeCommunity(user ? community.id : null);
  return (
    <main className="after-dark mx-auto min-h-[100dvh] max-w-lg px-4 pt-5 pb-24">
      <header className="mb-5 flex items-center justify-between gap-2">
        <Link to="/">
          <BrandLockup />
        </Link>
        <Button variant="glass" size="sm" asChild>
          <Link
            to="/c/$slug"
            params={{ slug: community.slug ?? community.id }}
            search={{ view: undefined }}
          >
            {t("schedule.community")}
          </Link>
        </Button>
      </header>
      <h1 className="text-xl font-semibold">{community.name}</h1>
      <p className="mb-5 text-sm text-muted-foreground">
        {t("schedule.title")} · {community.city}
      </p>
      <CommunitySchedule community={community} />
    </main>
  );
}
