import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/live")({
  head: () => ({
    meta: [
      { title: "Live-статус — Live Social" },
      {
        name: "description",
        content: "Поделитесь своим живым намерением и найдите людей рядом с таким же настроением.",
      },
      { property: "og:title", content: "Live-статус — Live Social" },
      {
        property: "og:description",
        content: "Расскажите, чем заняты в ближайшие часы, и найдите компанию рядом.",
      },
    ],
  }),
  component: LivePage,
});

const categories = ["Кофе", "Спорт", "Работа", "Прогулка", "Музыка", "Нетворкинг"];

function LivePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [intention, setIntention] = useState("");
  const [category, setCategory] = useState<string>(categories[0]);

  const statuses = useQuery({
    queryKey: ["live-statuses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("live_statuses")
        .select("id, intention, category, expires_at, user_id")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data;
    },
  });

  const createStatus = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("live_statuses").insert({
        user_id: user!.id,
        intention,
        category,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setIntention("");
      toast.success("Ваше намерение теперь живое");
      queryClient.invalidateQueries({ queryKey: ["live-statuses"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <AppShell title="Live" subtitle="Намерения на ближайшие часы">
      <Section title="Ваше намерение">
        <GlassCard className="space-y-4">
          <Input
            value={intention}
            onChange={(e) => setIntention(e.target.value)}
            placeholder="Например: ищу компанию на кофе в центре"
            maxLength={140}
          />
          <div className="flex flex-wrap gap-2">
            {categories.map((item) => (
              <Button
                key={item}
                type="button"
                size="sm"
                variant={category === item ? "social" : "glass"}
                onClick={() => setCategory(item)}
              >
                {item}
              </Button>
            ))}
          </div>
          <Button
            variant="live"
            className="w-full"
            disabled={!intention.trim() || createStatus.isPending}
            onClick={() => createStatus.mutate()}
          >
            Запустить Live-статус
          </Button>
        </GlassCard>
      </Section>

      <Section title="Живёт прямо сейчас" hint={statuses.isLoading ? "Загрузка…" : undefined}>
        <div className="grid gap-3">
          {(statuses.data ?? []).map((status) => (
            <GlassCard key={status.id} className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{status.intention}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {status.category ?? "Намерение"}
                </p>
              </div>
              <span className="bg-live/15 text-live shrink-0 rounded-full px-2.5 py-1 text-[0.65rem]">
                live
              </span>
            </GlassCard>
          ))}

          {!statuses.isLoading && (statuses.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="Пока тихо"
              description="Никто не поделился намерением — станьте первым, и вас увидят люди рядом."
            />
          ) : null}
        </div>
      </Section>
    </AppShell>
  );
}
