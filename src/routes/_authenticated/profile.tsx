import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  CalendarX,
  EyeOff,
  LogOut,
  Pencil,
  ShieldCheck,
  Store,
  Trash2,
  UserRound,
} from "lucide-react";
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
import {
  useCommunities,
  useEventMutations,
  useMyEvents,
  useMyPlaces,
  usePlaceMutations,
} from "@/lib/objects";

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

      <Section title="Мои места">
        <MyPlaces userId={user?.id} isBusiness={isBusiness} />
      </Section>

      <Section title="Мои события">
        <MyEvents userId={user?.id} />
      </Section>

      <Section title="Мои сообщества">
        <MyCommunities userId={user?.id} />
      </Section>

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

const placeStatusLabel: Record<string, string> = {
  pending: "На модерации",
  approved: "Опубликовано",
  rejected: "Отклонено",
};

/** Owner-side list of registered venues, including the ones awaiting moderation. */
function MyPlaces({ userId, isBusiness }: { userId?: string; isBusiness: boolean }) {
  const places = useMyPlaces(userId);
  const { update, remove } = usePlaceMutations();

  if (!places.data?.length) {
    return (
      <GlassCard className="text-sm text-muted-foreground">
        {isBusiness
          ? "Пока нет площадок. Добавьте место через «+» — оно появится здесь со статусом «на модерации»."
          : "Здесь появятся ваши площадки после регистрации через «+»."}
      </GlassCard>
    );
  }

  return (
    <div className="space-y-2">
      {places.data.map((place) => (
        <GlassCard key={place.id} className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{place.name}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {place.category ?? "Место"} · {place.address ?? place.city ?? "Лимассол"}
              </p>
            </div>
            <span
              className={`glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] ${
                place.status === "approved" ? "text-social" : "text-muted-foreground"
              }`}
            >
              {placeStatusLabel[place.status] ?? place.status}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              variant="glass"
              size="sm"
              className="flex-1"
              disabled={update.isPending}
              onClick={() => {
                const name = window.prompt("Название места", place.name)?.trim();
                if (!name) return;
                const description = window.prompt("Описание", place.description ?? "") ?? "";
                update.mutate(
                  { id: place.id, patch: { name, description: description.trim() || null } },
                  { onSuccess: () => toast.success("Место обновлено") },
                );
              }}
            >
              <Pencil className="size-4" aria-hidden /> Изменить
            </Button>
            <Button
              variant="glass"
              size="sm"
              className="flex-1"
              disabled={remove.isPending}
              onClick={() => {
                if (!window.confirm(`Удалить «${place.name}»?`)) return;
                remove.mutate(place.id, { onSuccess: () => toast.success("Место удалено") });
              }}
            >
              <Trash2 className="size-4" aria-hidden /> Удалить
            </Button>
          </div>
        </GlassCard>
      ))}
    </div>
  );
}

/** Events hosted by the current user with the full owner toolkit. */
function MyEvents({ userId }: { userId?: string }) {
  const events = useMyEvents(userId);
  const { update, cancel, remove } = useEventMutations(userId);

  if (!events.data?.length) {
    return (
      <GlassCard className="text-sm text-muted-foreground">
        Пока нет событий. Создайте первое через «+» — оно появится на карте и в разделе «События».
      </GlassCard>
    );
  }

  return (
    <div className="space-y-2">
      {events.data.map((event) => (
        <GlassCard key={event.id} className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{event.name}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {new Date(event.starts_at).toLocaleString("ru-RU", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · {event.place}
              </p>
            </div>
            <span
              className={`glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] ${
                event.status === "active" ? "text-social" : "text-muted-foreground"
              }`}
            >
              {event.status === "active" ? `${event.participants} участн.` : "Отменено"}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              variant="glass"
              size="sm"
              className="flex-1"
              disabled={update.isPending}
              onClick={() => {
                const name = window.prompt("Название события", event.name)?.trim();
                if (!name) return;
                const place = window.prompt("Место", event.place)?.trim();
                update.mutate(
                  { id: event.id, patch: { name, place: place || event.place } },
                  { onSuccess: () => toast.success("Событие обновлено") },
                );
              }}
            >
              <Pencil className="size-4" aria-hidden /> Изменить
            </Button>
            {event.status === "active" ? (
              <Button
                variant="glass"
                size="sm"
                className="flex-1"
                disabled={cancel.isPending}
                onClick={() =>
                  cancel.mutate(event.id, { onSuccess: () => toast.success("Событие отменено") })
                }
              >
                <CalendarX className="size-4" aria-hidden /> Отменить
              </Button>
            ) : (
              <Button
                variant="glass"
                size="sm"
                className="flex-1"
                disabled={remove.isPending}
                onClick={() => {
                  if (!window.confirm(`Удалить «${event.name}»?`)) return;
                  remove.mutate(event.id, { onSuccess: () => toast.success("Событие удалено") });
                }}
              >
                <Trash2 className="size-4" aria-hidden /> Удалить
              </Button>
            )}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}

/** Communities the user owns or belongs to, with pending requests highlighted. */
function MyCommunities({ userId }: { userId?: string }) {
  const communities = useCommunities(userId);
  const mine = (communities.data ?? []).filter((c) => c.isOwner || c.membership);

  if (!mine.length) {
    return (
      <GlassCard className="text-sm text-muted-foreground">
        Вы пока не состоите в сообществах. Найдите своё в разделе «Сообщества».
      </GlassCard>
    );
  }

  return (
    <div className="space-y-2">
      {mine.map((community) => (
        <GlassCard key={community.id} className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{community.name}</p>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {community.member_count} участников · {community.category ?? "Сообщество"}
            </p>
          </div>
          <span className="glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground">
            {community.isOwner
              ? "Владелец"
              : community.membership === "pending"
                ? "Заявка"
                : "Участник"}
          </span>
        </GlassCard>
      ))}
    </div>
  );
}
