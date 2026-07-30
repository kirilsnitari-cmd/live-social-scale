import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Crown, UserMinus, Users, X } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { DiscoverTabs } from "@/routes/events";
import { useAuth } from "@/hooks/useAuth";
import {
  useCommunities,
  useCommunityMembers,
  useCommunityMutations,
  type CommunityRow,
} from "@/lib/objects";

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
  const { user } = useAuth();
  const communities = useCommunities(user?.id);
  const [open, setOpen] = useState<CommunityRow | null>(null);

  const list = (communities.data ?? []).filter(
    (c) => c.visibility === "public" || c.isOwner || c.membership,
  );

  return (
    <AppShell title="Сообщества" subtitle="Локальные группы по интересам">
      <div className="mt-2">
        <DiscoverTabs active="communities" />
      </div>

      <Section title="Сообщества рядом" hint={communities.isLoading ? "Загрузка…" : undefined}>
        <div className="grid gap-3">
          {list.map((community) => (
            <CommunityCard
              key={community.id}
              community={community}
              onOpen={() => setOpen(community)}
            />
          ))}

          {!communities.isLoading && list.length === 0 ? (
            <EmptyState
              title="Сообществ пока нет"
              description="Создайте первое сообщество через «+» — оно появится на карте и в этом списке."
            />
          ) : null}
        </div>
      </Section>

      <CommunitySheet
        community={open ? (communities.data ?? []).find((c) => c.id === open.id) ?? open : null}
        onOpenChange={(next) => !next && setOpen(null)}
      />
    </AppShell>
  );
}

function CommunityCard({
  community,
  onOpen,
}: {
  community: CommunityRow;
  onOpen: () => void;
}) {
  const { join, leave } = useCommunityMutations();

  return (
    <GlassCard className="space-y-3">
      <button type="button" className="w-full text-left" onClick={onOpen}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
              {community.name}
              {community.isOwner ? <Crown className="size-3.5 text-live" aria-hidden /> : null}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {community.description ?? community.category ?? "Сообщество Live Social"}
            </p>
            {community.visibility === "private" ? (
              <p className="mt-1 text-[0.65rem] text-muted-foreground">Вступление по заявке</p>
            ) : null}
          </div>
          <span className="bg-social/15 text-social shrink-0 rounded-full px-2.5 py-1 text-[0.65rem]">
            {community.member_count} чел.
          </span>
        </div>
      </button>

      {community.isOwner ? (
        <Button variant="glass" size="sm" className="w-full" onClick={onOpen}>
          <Users className="size-4" aria-hidden /> Управлять
        </Button>
      ) : community.membership === "member" ? (
        <Button
          variant="glass"
          size="sm"
          className="w-full"
          disabled={leave.isPending}
          onClick={() =>
            leave.mutate(community.id, {
              onSuccess: () => toast.success("Вы вышли из сообщества"),
              onError: (error: Error) => toast.error(error.message),
            })
          }
        >
          Выйти
        </Button>
      ) : community.membership === "pending" ? (
        <Button
          variant="glass"
          size="sm"
          className="w-full"
          disabled={leave.isPending}
          onClick={() =>
            leave.mutate(community.id, {
              onSuccess: () => toast.success("Заявка отозвана"),
              onError: (error: Error) => toast.error(error.message),
            })
          }
        >
          Заявка отправлена · отозвать
        </Button>
      ) : (
        <Button
          variant="live"
          size="sm"
          className="w-full"
          disabled={join.isPending}
          onClick={() =>
            join.mutate(community.id, {
              onSuccess: (status) =>
                toast.success(status === "member" ? "Вы в сообществе" : "Заявка отправлена"),
              onError: (error: Error) => toast.error(error.message),
            })
          }
        >
          {community.visibility === "private" ? "Подать заявку" : "Вступить"}
        </Button>
      )}
    </GlassCard>
  );
}

function CommunitySheet({
  community,
  onOpenChange,
}: {
  community: CommunityRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const members = useCommunityMembers(community?.id);
  const { respond, removeMember } = useCommunityMutations();

  const pending = (members.data ?? []).filter((m) => m.status === "pending");
  const active = (members.data ?? []).filter((m) => m.status === "member");

  return (
    <Drawer open={Boolean(community)} onOpenChange={onOpenChange}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {community ? (
          <div className="space-y-4 pt-2">
            <DrawerTitle className="text-base">{community.name}</DrawerTitle>
            {community.description ? (
              <p className="text-sm text-muted-foreground">{community.description}</p>
            ) : null}

            {community.isOwner && pending.length ? (
              <div className="space-y-2">
                <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                  Заявки ({pending.length})
                </p>
                {pending.map((member) => (
                  <div
                    key={member.user_id}
                    className="glass flex items-center gap-2 rounded-2xl px-3 py-2"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {member.display_name ?? "Пользователь"}
                    </span>
                    <Button
                      variant="live"
                      size="sm"
                      onClick={() =>
                        respond.mutate(
                          { communityId: community.id, userId: member.user_id, accept: true },
                          { onSuccess: () => toast.success("Заявка принята") },
                        )
                      }
                    >
                      <Check className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="glass"
                      size="sm"
                      onClick={() =>
                        respond.mutate(
                          { communityId: community.id, userId: member.user_id, accept: false },
                          { onSuccess: () => toast.success("Заявка отклонена") },
                        )
                      }
                    >
                      <X className="size-4" aria-hidden />
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="space-y-2">
              <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                Участники ({active.length})
              </p>
              {active.map((member) => (
                <div
                  key={member.user_id}
                  className="glass flex items-center gap-2 rounded-2xl px-3 py-2"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {member.display_name ?? "Участник"}
                  </span>
                  {member.role === "owner" ? (
                    <Crown className="size-3.5 text-live" aria-hidden />
                  ) : community.isOwner ? (
                    <Button
                      variant="glass"
                      size="sm"
                      onClick={() =>
                        removeMember.mutate(
                          { communityId: community.id, userId: member.user_id },
                          { onSuccess: () => toast.success("Участник удалён") },
                        )
                      }
                    >
                      <UserMinus className="size-4" aria-hidden />
                    </Button>
                  ) : null}
                </div>
              ))}
              {active.length === 0 ? (
                <p className="text-xs text-muted-foreground">Пока никого.</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
