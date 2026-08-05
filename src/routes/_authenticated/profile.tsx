import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CalendarCheck, ChevronRight, EyeOff, LogOut, Pencil, ShieldCheck, Store, UserRound } from "lucide-react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  placeReviewState,
  VenueManagerSheet,
  type OwnedPlace,
} from "@/components/business/VenueManagerSheet";
import { interestLabel } from "@/config/interests";
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatar } from "@/lib/avatar";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { EmptyState, GlassCard, Section } from "@/components/ui/section";
import { openCreate } from "@/components/create/create-store";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { useCity } from "@/lib/city";
import { CityPicker } from "@/components/city/CityPicker";
import { LanguageSwitcher } from "@/components/settings/LanguageSwitcher";
import { InstallSection } from "@/components/settings/InstallApp";
import { LiveStatusCard } from "@/components/settings/LiveStatusCard";

import { parseMeetingLabel } from "@/config/meetingActivities";
import { formatMeetingTime } from "@/lib/interaction";
import { useInbox } from "@/lib/social";
import { useMyCommunities, useMyEvents } from "@/lib/participation";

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
  const { user, profile, roles, isBusiness, signOut } = useAuth();
  const { t } = useI18n();
  const { city } = useCity();
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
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
    // Optimistic: the switch flips instantly, the map query is refetched after.
    onMutate: async (hidden) => {
      await queryClient.cancelQueries({ queryKey: ["profile"] });
      const previous = queryClient.getQueryData(["profile", user?.id]);
      queryClient.setQueryData(["profile", user?.id], (old: unknown) =>
        old && typeof old === "object" ? { ...old, hide_from_map: hidden } : old,
      );
      return { previous };
    },
    onSuccess: async (hidden) => {
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      await queryClient.invalidateQueries({ queryKey: ["map", "markers"] });
      toast.success(hidden ? "Вы скрыты с карты" : "Вы снова видны на карте");
    },
    onError: (error: Error, _hidden, context) => {
      if (context?.previous !== undefined)
        queryClient.setQueryData(["profile", user?.id], context.previous);
      toast.error(error.message);
    },
  });

  return (
    <AppShell title="Профиль" subtitle={profile?.display_name ?? user?.email ?? undefined}>
      <Section title="Аккаунт">
        <GlassCard className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="bg-gradient-live glow-live flex size-12 items-center justify-center overflow-hidden rounded-2xl">
              {avatar ? (
                <img
                  loading="lazy"
                  decoding="async"
                  src={avatar}
                  alt=""
                  className="size-full object-cover"
                />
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

      <Section title="Мой Live-статус">
        <LiveStatusCard userId={user?.id} />
      </Section>

      <Section title="Установить Live Social">
        <InstallSection />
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

      <Section title={t("common.language")}>
        <GlassCard className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {t("common.english")} · {t("common.russian")}
          </p>
          <LanguageSwitcher />
        </GlassCard>
      </Section>

      <Section title={t("city.changeCity")}>
        <GlassCard className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm">
            <span className="block truncate font-medium">
              {city?.name || t("city.unknownCity")}
            </span>
            <span className="block text-xs text-muted-foreground">{t("city.chooseCityBody")}</span>
          </p>
          <Button variant="glass" size="sm" onClick={() => setCityPickerOpen(true)}>
            {t("city.changeCity")}
          </Button>
        </GlassCard>
      </Section>
      <CityPicker open={cityPickerOpen} onOpenChange={setCityPickerOpen} />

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
          {profile?.hide_from_map ? (
            <p className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-300">
              Вы скрыты: ваши Live-статусы видны только вам и не попадают в публичные запросы.
            </p>
          ) : null}
        </GlassCard>
      </Section>

      <Section title="Мои сообщества">
        <MyCommunities userId={user?.id} />
      </Section>

      <Section title="Мои события">
        <MyEvents userId={user?.id} />
      </Section>

      <Section title="Мои места">
        <MyPlaces userId={user?.id} isBusiness={isBusiness} />
      </Section>

      <Section title="Сессия">
        <Button
          variant="glass"
          className="w-full"
          onClick={async () => {
            await signOut();
            navigate({ to: "/auth", replace: true });
          }}
        >
          <LogOut className="size-4" /> Выйти
        </Button>
      </Section>
    </AppShell>
  );
}

/** Owner-side list of registered venues, including the ones awaiting moderation. */
function MyPlaces({ userId, isBusiness }: { userId?: string; isBusiness: boolean }) {
  const [managed, setManaged] = useState<OwnedPlace | null>(null);

  const places = useQuery({
    queryKey: ["places", "mine", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("places")
        .select(
          "id, name, category, address, city, status, description, photos, opening_hours, phone, website, review_note",
        )
        .eq("owner_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as OwnedPlace[];
    },
  });

  if (places.isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-20 rounded-3xl" />
        ))}
      </div>
    );
  }

  if (!places.data?.length) {
    return (
      <EmptyState
        title="Площадок пока нет"
        description="Добавьте место — после короткой проверки оно появится на живой карте города."
        action={
          <Button variant="social" onClick={() => openCreate("business")}>
            Добавить место
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-2">
      {places.data.map((place) => {
        const state = placeReviewState(place);
        return (
          <button
            key={place.id}
            type="button"
            onClick={() => setManaged(place)}
            className="glass flex w-full items-start justify-between gap-3 rounded-3xl p-4 text-left transition-all duration-200 active:scale-[0.99]"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{place.name}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {place.category ?? "Место"} · {place.address ?? place.city ?? "—"}
              </p>
              {place.status === "rejected" && place.review_note ? (
                <p className="text-destructive mt-1 line-clamp-2 text-xs">{place.review_note}</p>
              ) : null}
            </div>
            <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
          </button>
        );
      })}
      <VenueManagerSheet place={managed} onOpenChange={(open) => !open && setManaged(null)} />
    </div>
  );
}

/** Communities the user joined or requested to join. */
function MyCommunities({ userId }: { userId?: string }) {
  const communities = useMyCommunities(userId);

  if (!communities.data?.length) {
    return (
      <EmptyState
        title="Вы пока без сообществ"
        description="Найдите своих по интересам или соберите собственную группу рядом."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="glass" asChild>
              <Link to="/communities">Смотреть сообщества</Link>
            </Button>
            <Button variant="social" onClick={() => openCreate("community")}>
              Создать своё
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-2">
      {communities.data.map((row) => {
        const community = row.community as {
          id: string;
          name: string;
          category: string | null;
          member_count: number;
        } | null;
        if (!community) return null;
        return (
          <GlassCard key={community.id} className="flex items-center justify-between gap-3">
            <Link
              to="/community/$communityId"
              params={{ communityId: community.id }}
              className="min-w-0 flex-1"
            >
              <p className="flex items-center gap-1 text-sm font-semibold">
                <span className="truncate">{community.name}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {community.category ?? "Сообщество"} · {community.member_count} участников
              </p>
            </Link>
            <span className="glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground">
              {row.status === "pending" ? "Заявка" : row.role === "owner" ? "Владелец" : "Участник"}
            </span>
          </GlassCard>
        );
      })}
    </div>
  );
}

/** Events the user is going to or marked as interesting. */
function MyEvents({ userId }: { userId?: string }) {
  const events = useMyEvents(userId);

  if (!events.data?.length) {
    return (
      <EmptyState
        title="Событий пока нет"
        description="Присоединяйтесь к событию на карте или проведите своё — с местом, временем и числом гостей."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="glass" asChild>
              <Link to="/">Открыть карту</Link>
            </Button>
            <Button variant="live" onClick={() => openCreate("event")}>
              Создать событие
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-2">
      {events.data.map((row) => {
        const event = row.event as {
          id: string;
          name: string;
          place: string;
          city: string | null;
          starts_at: string;
        } | null;
        if (!event) return null;
        return (
          <GlassCard key={event.id} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{event.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[event.place, event.city].filter(Boolean).join(" · ")} ·{" "}
                {new Date(event.starts_at).toLocaleString("ru-RU", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
            <span className="glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground">
              {row.status === "going" ? "Иду" : "Интересно"}
            </span>
          </GlassCard>
        );
      })}
    </div>
  );
}
