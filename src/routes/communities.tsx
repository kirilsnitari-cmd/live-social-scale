import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { openCreate } from "@/components/create/create-store";
import { Skeleton } from "@/components/ui/skeleton";
import { CommunityActions } from "@/components/social/CommunityActions";
import { supabase } from "@/integrations/supabase/client";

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
  const communities = useQuery({
    queryKey: ["communities", "public"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("communities")
        .select("id, name, description, category, city, member_count, visibility")
        .eq("visibility", "public")
        .order("member_count", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell
      title="Сообщества"
      subtitle="Локальные группы по интересам"
      action={
        <Button variant="glass" size="icon" aria-label="Создать сообщество">
          <Plus className="size-4 text-live" />
        </Button>
      }
    >
      <Section title="Открытые сообщества" hint={communities.isLoading ? "Загрузка…" : undefined}>
        <div className="grid gap-3">
          {(communities.data ?? []).map((community) => (
            <GlassCard key={community.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{community.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {community.description ?? community.category ?? "Сообщество Live Social"}
                  </p>
                </div>
                <span className="bg-social/15 text-social shrink-0 rounded-full px-2.5 py-1 text-[0.65rem]">
                  {community.member_count} чел.
                </span>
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
            <EmptyState
              title="Соберите первое сообщество"
              description="Люди с общим интересом находят друг друга здесь. Создайте группу — это пять коротких шагов."
              action={
                <Button variant="live" size="lg" onClick={() => openCreate("community")}>
                  <Users className="size-4" aria-hidden /> Создать сообщество
                </Button>
              }
            />
          ) : null}
        </div>
      </Section>
    </AppShell>
  );
}
