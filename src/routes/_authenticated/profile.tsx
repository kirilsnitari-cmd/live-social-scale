import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CalendarCheck, EyeOff, LogOut, Pencil, ShieldCheck, Store, UserRound } from "lucide-react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { interestLabel } from "@/config/interests";
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatar } from "@/lib/avatar";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { parseMeetingLabel } from "@/config/meetingActivities";
import { formatMeetingTime } from "@/lib/interaction";
import { useInbox } from "@/lib/social";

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
  const queryClient = useQueryClient();
  const [avatar, setAvatar] = useState<string | null>(null);
  const inbox = useInbox(user?.id);
  const meetings = (inbox.data?.connections ?? []).filter(
    (c) => c.meeting_status === "completed" || c.meetings_completed > 0,
  );
  const meetingsTotal = meetings.reduce((sum, c) => sum + Math.max(c.meetings_completed, 1), 0);

  useEffect(() => {
    void resolveAvatar(profile?.avatar_url).then(setAvatar);
  }, [profile?.avatar_url]);

  const privacy = useMutation({
    mutationFn: async (hidden: boolean) => {
      const { error } = await supabase
        .from("profiles")
        .update({ hide_from_map: hidden })
        .eq("id", user!.id);
      if (error) throw error;
      return hidden;
    },
    onSuccess: async (hidden) => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      toast.success(hidden ? "Вы скрыты с карты" : "Вы снова видны на карте");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <AppShell title="Профиль" subtitle={profile?.display_name ?? user?.email ?? undefined}>
      <Section title="Аккаунт">
        <GlassCard className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="bg-gradient-live glow-live flex size-12 items-center justify-center overflow-hidden rounded-2xl">
              {avatar ? (
                <img src={avatar} alt="" className="size-full object-cover" />
              ) : (
                <UserRound className="size-5 text-live-foreground" aria-hidden />
              )}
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

          {profile?.bio ? <p className="text-sm text-muted-foreground">{profile.bio}</p> : null}

          {profile?.interests?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.interests.map((id) => (
                <span
                  key={id}
                  className="glass rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground"
                >
                  {interestLabel(id)}
                </span>
              ))}
            </div>
          ) : null}

          <Button
            variant="glass"
            className="w-full"
            onClick={() => navigate({ to: "/onboarding" })}
          >
            <Pencil className="size-4" /> Редактировать профиль
          </Button>
        </GlassCard>
      </Section>

      <Section title="История встреч">
        {meetings.length ? (
          <div className="space-y-2">
            <GlassCard className="flex items-center gap-3">
              <span className="bg-live/15 text-live grid size-10 place-items-center rounded-2xl">
                <CalendarCheck className="size-4" aria-hidden />
              </span>
              <p className="text-sm">
                Встреч в реальной жизни: <span className="font-semibold">{meetingsTotal}</span>
              </p>
            </GlassCard>
            {meetings.map((c) => {
              const meeting = parseMeetingLabel(c.meeting_label);
              const when = formatMeetingTime(c.meeting_at);
              return (
                <GlassCard key={c.id} className="flex items-center gap-3">
                  <span
                    className="bg-social/15 grid size-10 place-items-center rounded-2xl text-lg"
                    aria-hidden
                  >
                    {meeting.activity?.emoji ?? "📍"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {meeting.title} с {c.peer?.display_name ?? "друг"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[meeting.place, when].filter(Boolean).join(" · ") || "Состоялась"}
                    </p>
                  </div>
                </GlassCard>
              );
            })}
          </div>
        ) : (
          <GlassCard>
            <p className="text-sm text-muted-foreground">
              Пока ни одной встречи. Скажите «Привет» на карте и предложите активность — здесь
              появится, например, «☕ Кофе с Анной».
            </p>
          </GlassCard>
        )}
      </Section>

      <Section title="Приватность">
        <GlassCard className="space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">
              <EyeOff className="size-4 text-social" aria-hidden /> Скрыть меня с карты
            </span>
            <Switch
              checked={Boolean(profile?.hide_from_map)}
              disabled={privacy.isPending}
              onCheckedChange={(next) => privacy.mutate(next)}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Другие видят только приблизительную зону вашего чек-ина, точные координаты никогда не
            передаются. С этим переключателем вы исчезаете с карты мгновенно.
          </p>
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
