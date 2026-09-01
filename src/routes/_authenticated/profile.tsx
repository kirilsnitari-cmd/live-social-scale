import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  LogOut,
  MapPin,
  MoreHorizontal,
  Pencil,
  Settings as SettingsIcon,
  Share2,
  UserRound,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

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
import { useI18n, translate, getLocale, systemIntlLocale } from "@/i18n";
import { LiveStatusCard } from "@/components/settings/LiveStatusCard";

import { shareApp } from "@/lib/share";
import { toast } from "sonner";
import { useMyEvents } from "@/lib/participation";
import { relationLabel, useMyCommunityCollection } from "@/lib/my-communities";
import { useRealtimeMyMemberships } from "@/lib/realtime";
import { categoryLabel } from "@/config/liveActivities";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: translate(getLocale(), "profile.k1") },
      {
        name: "description",
        content: translate(getLocale(), "profile.k2"),
      },
      { property: "og:title", content: translate(getLocale(), "profile.k1") },
      { property: "og:description", content: translate(getLocale(), "profile.k3") },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, profile, isBusiness, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [avatar, setAvatar] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  // Cross-account membership changes (approval, invite, removal, role) land on
  // this screen without a manual refresh.
  useRealtimeMyMemberships(user?.id);

  useEffect(() => {
    void resolveAvatar(profile?.avatar_url).then(setAvatar);
  }, [profile?.avatar_url]);

  return (
    <AppShell
      title={t("personPersonid.k5")}
      subtitle={profile?.display_name ?? user?.email ?? undefined}
      action={<ProfileMenu onSignOut={() => setConfirmSignOut(true)} />}
    >
      {/* Person first: who you are, not which database role you hold. */}
      <GlassCard className="mt-1 space-y-3">
        <div className="flex items-center gap-3">
          <span className="bg-gradient-live flex size-14 items-center justify-center overflow-hidden rounded-2xl">
            {avatar ? (
              <img
                loading="lazy"
                decoding="async"
                src={avatar}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <UserRound className="size-6 text-live-foreground" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">
              {profile?.display_name ?? t("profile.k6")}
            </p>
            {profile?.city ? (
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                <MapPin className="size-3 shrink-0" aria-hidden />
                {profile.city}
              </p>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 shrink-0 px-2 text-xs text-muted-foreground"
            onClick={() => navigate({ to: "/onboarding" })}
          >
            <Pencil className="size-3.5" aria-hidden />
            {t("ui.k28")}
          </Button>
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
      </GlassCard>

      <Section title={t("profile.k7")}>
        <LiveStatusCard userId={user?.id} />
      </Section>

      <Section title={t("profile.k8")}>
        <MyCommunities userId={user?.id} />
      </Section>

      <Section title={t("profile.k9")}>
        <MyEvents userId={user?.id} />
      </Section>

      {/* Venue inventory is a business capability — never shown to a person. */}
      {isBusiness ? (
        <Section title={t("profile.k10")}>
          <MyPlaces userId={user?.id} />
        </Section>
      ) : null}

      <AlertDialog open={confirmSignOut} onOpenChange={setConfirmSignOut}>
        <AlertDialogContent className="glass">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("profile.k27")}</AlertDialogTitle>
            <AlertDialogDescription>{t("profile.k28")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await signOut();
                navigate({ to: "/auth", replace: true });
              }}
            >
              {t("auth.signOut")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

/**
 * Secondary utility actions live behind one compact overflow, so the Profile
 * stays person-first. Radix owns focus, outside-tap and keyboard behaviour.
 */
function ProfileMenu({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useI18n();
  const referral = useQuery({
    queryKey: ["referral-code", "profile-menu"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_referral_code");
      if (error) throw error;
      return (data as string | null) ?? null;
    },
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 text-muted-foreground"
          aria-label={t("profile.more")}
        >
          <MoreHorizontal className="size-5" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="glass w-56"
      >
        <DropdownMenuItem asChild>
          <Link to="/settings" className="flex items-center gap-2">
            <SettingsIcon className="size-4" aria-hidden /> {t("settings.title")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            // Reuses the canonical referral share — no second share system.
            void (async () => {
              if (!referral.data) {
                toast.error(t("shareApp.codeFailed"));
                return;
              }
              await shareApp(referral.data, t);
            })();
          }}
        >
          <Share2 className="size-4" aria-hidden /> {t("profile.inviteFriends")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut className="size-4" aria-hidden /> {t("auth.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Compact collection footer, labelled with its real destination. */
function ViewAll({ to, label }: { to: "/my-communities" | "/meetings"; label: string }) {
  return (
    <Button variant="ghost" size="sm" className="text-primary h-8 w-full text-xs" asChild>
      <Link to={to}>
        {label}
        <ChevronRight className="size-3.5" aria-hidden />
      </Link>
    </Button>
  );
}

/** Owner-side list of registered venues, including the ones awaiting moderation. */
function MyPlaces({ userId }: { userId?: string }) {
  const { t } = useI18n();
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
        title={t("profile.k11")}
        description={t("profile.k12")}
        action={
          <Button variant="social" onClick={() => openCreate("business")}>
            {t("ui.k29")}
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
                {categoryLabel(place.category) || t("eventForm.k32")} ·{" "}
                {place.address ?? place.city ?? "—"}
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

/** Communities the user owns, hosts, joined, or requested to join. */
function MyCommunities({ userId }: { userId?: string }) {
  const { t } = useI18n();
  const communities = useMyCommunityCollection(userId);

  if (!communities.data?.length) {
    return (
      <EmptyState
        title={t("profile.k14")}
        description={t("profile.k15")}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="glass" asChild>
              <Link to="/communities">{t("profile.k24")}</Link>
            </Button>
            <Button variant="social" onClick={() => openCreate("community")}>
              {t("ui.k30")}
            </Button>
          </div>
        }
      />
    );
  }

  // Compact by design: a few, then "View all" in the personal collection.
  const shown = communities.data.slice(0, 4);

  return (
    <div className="space-y-2">
      {shown.map((row) => (
        <GlassCard key={row.id} className="flex items-center justify-between gap-3">
          {row.slug ? (
            <Link to="/c/$slug" params={{ slug: row.slug }} className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-sm font-semibold">
                <span className="truncate">{row.name}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {categoryLabel(row.category) || t("createSheet.k6")} ·{" "}
                {t("labels.membersCount", { count: row.member_count })}
              </p>
            </Link>
          ) : (
            <Link
              to="/community/$communityId"
              params={{ communityId: row.id }}
              className="min-w-0 flex-1"
            >
              <p className="flex items-center gap-1 text-sm font-semibold">
                <span className="truncate">{row.name}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {categoryLabel(row.category) || t("createSheet.k6")} ·{" "}
                {t("labels.membersCount", { count: row.member_count })}
              </p>
            </Link>
          )}
          <span className="glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground">
            {relationLabel(row.relation, t)}
          </span>
        </GlassCard>
      ))}
      {communities.data.length > shown.length ? <ViewAll to="/my-communities" label={t("profile.k26")} /> : null}
    </div>
  );
}

/** Events the user is going to or marked as interesting. */
function MyEvents({ userId }: { userId?: string }) {
  const { t } = useI18n();
  const events = useMyEvents(userId);

  if (!events.data?.length) {
    return (
      <EmptyState
        title={t("profile.k20")}
        description={t("profile.k21")}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="glass" asChild>
              <Link to="/">{t("profile.k25")}</Link>
            </Button>
            <Button variant="live" onClick={() => openCreate("event")}>
              {t("ui.k31")}
            </Button>
          </div>
        }
      />
    );
  }

  const shown = events.data.slice(0, 3);

  return (
    <div className="space-y-2">
      {shown.map((row) => {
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
            <Link
              to="/event/$eventId"
              params={{ eventId: event.id }}
              className="min-w-0 flex-1"
            >
              <p className="flex items-center gap-1 text-sm font-semibold">
                <span className="truncate">{event.name}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {[event.place, event.city].filter(Boolean).join(" · ")} ·{" "}
                {new Date(event.starts_at).toLocaleString(systemIntlLocale(), {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </Link>
            <span className="glass shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] text-muted-foreground">
              {row.status === "going" ? t("profile.k22") : t("agendaEventCard.k7")}
            </span>
          </GlassCard>
        );
      })}
      <ViewAll to="/meetings" label={t("profile.openSchedule")} />
    </div>
  );
}
