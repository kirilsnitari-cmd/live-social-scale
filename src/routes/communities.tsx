import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { openCreate } from "@/components/create/create-store";
import { EmptyCityState } from "@/components/city/EmptyCityState";
import { Skeleton } from "@/components/ui/skeleton";
import { CommunityActions } from "@/components/social/CommunityActions";
import { ShareCommunityButton } from "@/components/social/ShareCommunityButton";
import { supabase } from "@/integrations/supabase/client";
import { useCity } from "@/lib/city";

export const Route = createFileRoute("/communities")({
  head: () => ({
    meta: [
      { title: "Сообщества — Live Social" },
      {
        name: "description",
        content:
          "Открытые сообщества Live Social: находите единомышленников по интересам и районам рядом с вами.",
      },
      { property: "og:title", content: "Сообщества — Live Social" },
      {
        property: "og:description",
        content: "Находите локальные сообщества по интересам и вступайте в них за пару секунд.",
      },
    ],
  }),
  component: CommunitiesPage,
});

function CommunitiesPage() {
  // One global active city drives this list, exactly like the map.
  const { city } = useCity();
  const cityName = city?.name?.trim() || null;

  const communities = useQuery({
    queryKey: ["communities", "public", cityName],
    queryFn: async () => {
      let query = supabase
        .from("communities")
        .select("id, name, description, category, city, member_count, visibility")
        .eq("visibility", "public")
        .order("member_count", { ascending: false })
        .limit(30);
      if (cityName) query = query.ilike("city", cityName);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell
      title="Сообщества"
      subtitle={cityName ? `Локальные группы · ${cityName}` : "Локальные группы по интересам"}
      action={
        <Button
          variant="glass"
          size="icon"
          aria-label="Создать сообщество"
          onClick={() => openCreate("community")}
        >
          <Plus className="size-4 text-live" />
        </Button>
      }
    >
      <Section title="Открытые сообщества" hint={communities.isLoading ? "Загрузка…" : undefined}>
        <div className="grid gap-3">
          {(communities.data ?? []).map((community) => (
            <GlassCard key={community.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <Link
                  to="/community/$communityId"
                  params={{ communityId: community.id }}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="flex items-center gap-1 text-sm font-semibold">
                    <span className="truncate">{community.name}</span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {community.description ?? community.category ?? "Сообщество Live Social"}
                  </p>
                </Link>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="bg-social/15 text-social rounded-full px-2.5 py-1 text-[0.65rem]">
                    {community.member_count} чел.
                  </span>
                  <ShareCommunityButton community={community} withLabel={false} size="icon" />
                </div>
              </div>
              <CommunityActions communityId={community.id} compact />
            </GlassCard>
          ))}

          {communities.isLoading
            ? Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-28 w-full rounded-3xl" />
              ))
            : null}

          {!communities.isLoading && (communities.data?.length ?? 0) === 0 ? (
            <EmptyCityState cityName={cityName ?? undefined} compact />
          ) : null}
        </div>
      </Section>
    </AppShell>
  );
}
