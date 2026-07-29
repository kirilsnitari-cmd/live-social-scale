import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogOut, ShieldCheck, Store, UserRound } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Профиль — Live Social" },
      {
        name: "description",
        content: "Ваш профиль Live Social: тип аккаунта, роли и настройки приватности.",
      },
      { property: "og:title", content: "Профиль — Live Social" },
      { property: "og:description", content: "Управляйте аккаунтом и ролями в Live Social." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, profile, roles, isBusiness, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <AppShell title="Профиль" subtitle={profile?.display_name ?? user?.email ?? undefined}>
      <Section title="Аккаунт">
        <GlassCard className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="bg-gradient-live glow-live flex size-12 items-center justify-center rounded-2xl">
              <UserRound className="size-5 text-live-foreground" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {profile?.display_name ?? "Без имени"}
              </p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {roles.map((role) => (
              <span
                key={role}
                className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.7rem]"
              >
                {role === "admin" ? (
                  <ShieldCheck className="size-3.5 text-live" aria-hidden />
                ) : role === "business" ? (
                  <Store className="size-3.5 text-social" aria-hidden />
                ) : (
                  <UserRound className="size-3.5 text-social" aria-hidden />
                )}
                {role}
              </span>
            ))}
          </div>
        </GlassCard>
      </Section>

      {isBusiness ? (
        <Section title="Бизнес-пространство">
          <GlassCard className="text-sm text-muted-foreground">
            Инструменты для площадок — управление местами, аудиторией и объявлениями — появятся в
            следующем модуле.
          </GlassCard>
        </Section>
      ) : null}

      {isAdmin ? (
        <Section title="Администрирование">
          <GlassCard className="text-sm text-muted-foreground">
            Модерация сообществ, мест и жалоб доступна на уровне ролей.
          </GlassCard>
        </Section>
      ) : null}

      <Section title="Сессия">
        <Button
          variant="glass"
          className="w-full"
          onClick={async () => {
            await signOut();
            navigate({ to: "/auth" });
          }}
        >
          <LogOut className="size-4" /> Выйти
        </Button>
      </Section>
    </AppShell>
  );
}
