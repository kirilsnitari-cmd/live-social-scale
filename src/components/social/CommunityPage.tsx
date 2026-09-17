/**
 * The interactive community page for signed-in users — the single member-facing
 * implementation behind `/c/<slug>` (and the slugless legacy fallback).
 *
 * Hierarchy is deliberate and answers the questions in the order a person asks
 * them: what is this (Hero) → what is the next real-world thing I can join
 * (Next up) → who is out right now (Now) → what else is planned (Schedule) →
 * who is here (Members) → the rest (About). Map-first stays intact: live
 * members and events always lead back to the main map or to a public event page.
 */
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarClock,
  CalendarPlus,
  ChevronRight,
  Crown,
  MapPin,
  Radio,
  Tag,
  Trash2,
  Users,
} from "lucide-react";

import { toast } from "sonner";

import { BrandLockup } from "@/components/brand/BrandMark";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { CreateSheet } from "@/components/create/CreateSheet";
import { useCreateLauncher } from "@/components/create/create-store";
import { CommunityActions } from "@/components/social/CommunityActions";
import { CommunityAnnouncements } from "@/components/social/CommunityAnnouncements";
import { CommunityNotificationsSheet } from "@/components/social/CommunityNotificationsSheet";
import { CommunityMembersSheet } from "@/components/social/CommunityMembersSheet";
import { CommunityShareMenu } from "@/components/social/CommunityShareMenu";
import { CommunityAccessSheet } from "@/components/social/CommunityAccessSheet";
import { CommunityInviteSheet } from "@/components/social/CommunityInviteSheet";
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
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { AvatarStack, EntityRow, EntityThumb, LivePip } from "@/components/ui/entity";

import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, memberCountLabel } from "@/i18n";
import { useCommunityEvents, useCommunityLive } from "@/lib/community-live";
import type { PublicCommunityCard } from "@/lib/community-share.functions";
import { openCreate } from "@/components/create/create-store";
import { useCommunity, useCommunityMembers, useDeleteCommunity } from "@/lib/participation";
import { can, communityRoleFor, communityRoleLabel } from "@/lib/permissions";
import { useRealtimeCommunity } from "@/lib/realtime";
import { formatShareWhen } from "@/lib/share";
import { categoryLabel } from "@/config/liveActivities";
import { discoverabilityOf, joinPolicyOf } from "@/lib/community-visibility";
import { publishPolicyOf, useCommunityPublishRights } from "@/lib/community-publishing";
import { CommunityModeration } from "@/components/social/CommunityModeration";
import { CommunityScheduleAssistant } from "@/components/social/CommunityScheduleAssistant";

export function CommunityPage({ community }: { community: PublicCommunityCard }) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  // Keeps this open page current when *another* authorized user joins, is
  // approved, leaves, or a host publishes/cancels a community event.
  useRealtimeCommunity(community.id);
  const live = useCommunityLive(community.id);
  const liveMembers = live.data ?? [];
  const details = useCommunity(community.id, user?.id);
  const members = useCommunityMembers(community.id);
  const [membersOpen, setMembersOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const navigate = useNavigate();
  const remove = useDeleteCommunity(user?.id);
  // This route has no bottom navigation, so the page hosts its own create
  // sheet to make the global "+" store work here too.
  const createLauncher = useCreateLauncher();

  // Scoped role: my standing inside *this* community, never a global role.
  const role = communityRoleFor({
    userId: user?.id,
    ownerId: community.owner_id,
    // Keep the real stored role (owner/host/admin/member) — collapsing it to
    // "member" would hide host-authorized actions from actual hosts.
    membershipRole: details.data?.myRole ?? null,
    membershipStatus: details.data?.mine ?? null,
  });
  const canPublish = can.createCommunityEvent(role);
  const canGoLive = can.goLiveInCommunity(role);
  // Publishing rights come from the community's own policy, not from the role
  // alone: an approved member may submit an event for review.
  const rights = useCommunityPublishRights(community.id, user?.id);
  const canManageEvents = canPublish || Boolean(rights.data?.canManage);
  const canSubmitEvent = Boolean(rights.data?.canSubmit);
  const submissionNeedsReview = Boolean(rights.data?.needsReview);

  // The loader card comes from the *public* community payload, which returns an
  // empty schedule and a teaser for private communities. A member must see the
  // real schedule, so the authorized RLS-scoped query is the source of truth
  // here and the public card is only the server-rendered fallback. This is also
  // what makes a newly published community event appear over realtime.
  const scheduleQuery = useCommunityEvents(community.id);
  const goingByEvent = new Map(community.upcoming.map((event) => [event.id, event.going]));
  const schedule = scheduleQuery.data?.length
    ? scheduleQuery.data.map((event) => ({
        id: event.id,
        name: event.name,
        place: event.place,
        city: event.city,
        starts_at: event.starts_at,
        going: goingByEvent.get(event.id) ?? null,
        // Real imagery only: the event cover, else the community's own cover.
        cover_src: event.cover_src ?? community.cover_src ?? null,
      }))
    : community.upcoming.map((event) => ({
        id: event.id,
        name: event.name,
        place: event.place,
        city: event.city,
        starts_at: event.starts_at,
        going: event.going as number | null,
        cover_src: community.cover_src ?? null,
      }));
  // Same reason: the live member count for a private community only arrives
  // through the authorized detail query.
  const memberCount = details.data?.member_count ?? community.member_count;

  const [nextUp, ...laterEvents] = schedule;

  return (
    <div className="after-dark mx-auto min-h-[100dvh] w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
      <header className="mb-4 flex items-center justify-between gap-3">
        <Link to="/" aria-label="LiveSocial">
          <BrandLockup className="glow-brand" />
        </Link>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <CommunityShareMenu community={community} />
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      {/* The cover is the emotional hero: full-bleed image, scrim only under the
          text, identity (name + category/city) sitting on top of it. */}
      <div className="relative overflow-hidden rounded-3xl">
        {community.cover_src ? (
          <img
            src={community.cover_src}
            alt={community.name}
            loading="lazy"
            decoding="async"
            className="h-44 w-full object-cover"
          />
        ) : (
          <div className="bg-gradient-live h-28 w-full opacity-90" aria-hidden />
        )}
        <div className="hero-scrim absolute inset-x-0 bottom-0 p-4 pt-10">
          <h1 className="text-xl leading-tight font-bold text-night-foreground">{community.name}</h1>
          <p className="mt-0.5 truncate text-xs text-night-foreground/80">
            {[categoryLabel(community.category), community.city].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      {/* Identity line: people first, then my relationship, then live energy. */}
      <div className="mt-3 flex items-center gap-3">
        <AvatarStack
          people={(members.data ?? []).slice(0, 5).map((member) => ({
            key: member.user_id,
            image: member.avatar,
            label: member.display_name,
          }))}
          total={memberCount}
          size="md"
        />
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {memberCountLabel(memberCount, locale)}
        </p>
        {liveMembers.length ? <LivePip label={String(liveMembers.length)} /> : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {community.owner_name && role !== "owner" ? (
          <StatusBadge>{t("communityPage.owner", { name: community.owner_name })}</StatusBadge>
        ) : null}
        {role ? (
          <StatusBadge tone={canPublish ? "warning" : "social"}>
            {canPublish ? <Crown className="size-3" aria-hidden /> : null}
            {communityRoleLabel[role]}
          </StatusBadge>
        ) : null}
      </div>

      <div className="mt-3">
        <CommunityActions communityId={community.id} compact />
      </div>

      {/* ---------- Next up ---------- */}
      {nextUp ? (
        <Section title={t("communityPage.k1")}>
          <Link to="/event/$eventId" params={{ eventId: nextUp.id }} className="block">
            <GlassCard className="cream-card hover:border-event-orange/50 p-3 transition-colors duration-300">
              <EntityRow
                media={
                  <EntityThumb src={nextUp.cover_src} kind="event" accent="social" size="lg" />
                }
                title={nextUp.name}
                meta={
                  <>
                    <span className="text-foreground/80 font-medium">
                      {formatShareWhen(nextUp.starts_at, locale)}
                    </span>
                    {[nextUp.place, nextUp.city].filter(Boolean).length
                      ? ` · ${[nextUp.place, nextUp.city].filter(Boolean).join(" · ")}`
                      : null}
                  </>
                }
                detail={
                  nextUp.going !== null ? (
                    <span className="text-xs text-muted-foreground">
                      {t("communityPage.going", { count: nextUp.going })}
                    </span>
                  ) : null
                }
                right={<CalendarClock className="text-social size-4" aria-hidden />}
              />
            </GlassCard>
          </Link>
        </Section>
      ) : null}

      {/* ---------- Now ---------- */}
      <Section
        title={t("communityPage.liveTitle")}
        hint={
          liveMembers.length ? t("communityPage.liveNow", { count: liveMembers.length }) : undefined
        }
      >
        <div className="space-y-2.5">
          {liveMembers.length ? (
            // Presentation only — "View on map" below is the single entry point.
            <div className="glass flex items-center gap-3 rounded-2xl p-3">
              <AvatarStack
                people={liveMembers.slice(0, 6).map((member) => ({
                  key: member.id,
                  image: member.image,
                  label: member.title,
                }))}
                total={liveMembers.length}
                size="md"
              />
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {liveMembers.length === 1 ? liveMembers[0].title : null}
              </span>
              <LivePip label={String(liveMembers.length)} />
            </div>
          ) : live.isLoading ? (
            <Skeleton className="h-14 w-full rounded-2xl" />
          ) : (
            <p className="text-sm text-muted-foreground">{t("communityPage.noLive")}</p>
          )}
          {/* Compact icon + label actions instead of a stack of giant buttons. */}
          <div className="flex flex-wrap gap-2">
            <Button variant="glass" size="sm" className="min-w-0 flex-1" asChild>
              <Link to="/" search={{ community: community.id, cname: community.name }}>
                <MapPin className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{t("communityPage.viewOnMap")}</span>
              </Link>
            </Button>
            {canGoLive ? (
              <Button
                variant="gradient"
                size="sm"
                className="min-w-0 flex-1"
                onClick={() =>
                  openCreate("live", { communityId: community.id, communityName: community.name })
                }
              >
                <Radio className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{t("ui.k92")}</span>
              </Button>
            ) : null}
          </div>
        </div>
      </Section>

      {/* ---------- Schedule ---------- */}
      <Section title={t("communityPage.eventsTitle")}>
        <div className="grid gap-2.5">
          {laterEvents.map((event) => (
            <Link
              key={event.id}
              to="/event/$eventId"
              params={{ eventId: event.id }}
              className="block"
            >
              <GlassCard className="hover:border-social/40 p-3 transition-colors duration-300">
                <EntityRow
                  media={<EntityThumb src={event.cover_src} kind="event" accent="social" />}
                  title={event.name}
                  meta={
                    <>
                      <span className="text-foreground/80 font-medium">
                        {formatShareWhen(event.starts_at, locale)}
                      </span>
                      {[event.place, event.city].filter(Boolean).length
                        ? ` · ${[event.place, event.city].filter(Boolean).join(" · ")}`
                        : null}
                    </>
                  }
                  detail={
                    event.going !== null ? (
                      <span className="text-xs text-muted-foreground">
                        {t("communityPage.going", { count: event.going })}
                      </span>
                    ) : null
                  }
                  right={<ChevronRight className="size-4 text-muted-foreground" aria-hidden />}
                />
              </GlassCard>
            </Link>
          ))}
          {!schedule.length && scheduleQuery.isLoading ? (
            <Skeleton className="h-20 w-full rounded-2xl" />
          ) : null}
          {!schedule.length && !scheduleQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{t("communityPage.noEvents")}</p>
          ) : null}
          {canSubmitEvent ? (
            <Button
              variant="glass"
              size="sm"
              className="self-start"
              onClick={() =>
                openCreate("event", { communityId: community.id, communityName: community.name })
              }
            >
              <CalendarPlus className="size-4" aria-hidden />
              {submissionNeedsReview
                ? locale.startsWith("ru")
                  ? "Предложить событие"
                  : "Suggest an event"
                : t("communityPage.createEvent")}
            </Button>
          ) : null}
          {/* Host tool: paste a schedule and review the proposed events. */}
          {canManageEvents ? (
            <CommunityScheduleAssistant
              communityId={community.id}
              communityName={community.name}
            />
          ) : null}
        </div>
      </Section>

      {/* ---------- Moderation ---------- */}
      {/* Only managers see submissions; pending rows are invisible everywhere
          else until they are approved. */}
      {canManageEvents ? <CommunityModeration communityId={community.id} /> : null}

      {/* ---------- Members ---------- */}
      <Section title={t("communityPage.k2")}>
        {members.data?.length ? (
          <button
            type="button"
            onClick={() => setMembersOpen(true)}
            className="glass flex w-full items-center gap-3 rounded-2xl p-3 text-left"
          >
            <AvatarStack
              people={members.data.slice(0, 6).map((member) => ({
                key: member.user_id,
                image: member.avatar,
                label: member.display_name,
              }))}
              total={memberCount}
              size="md"
            />
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {memberCountLabel(memberCount, locale)}
            </span>
            <span className="text-social shrink-0 text-xs font-semibold">{t("ui.k44")}</span>
          </button>
        ) : members.isLoading ? (
          <Skeleton className="h-14 w-full rounded-2xl" />
        ) : (
          <p className="text-sm text-muted-foreground">{t("ui.k43")}</p>
        )}
      </Section>

      {/* ---------- Announcements ---------- */}
      {/* Host broadcasts sit after the group's real-world life; the same row is
          delivered to the Notification Center. */}
      <CommunityAnnouncements communityId={community.id} canPublish={canPublish} />

      {/* ---------- About ---------- */}
      <Section title={t("communityPage.about")}>
        <GlassCard className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {community.description ?? t("communityPage.k3")}
          </p>
          {/* Membership settings and the destructive "leave" live at the bottom:
              secondary to the group's actual life above. */}
          {role ? <CommunityNotificationsSheet communityId={community.id} /> : null}
          {/* Two distinct concepts, side by side and never conflated: the header
              Share/QR hand out the public page, while "Invite people" mints a
              secure credential that can actually grant membership. */}
          {canPublish ? (
            <CommunityInviteSheet communityId={community.id} communityName={community.name} />
          ) : null}
          {can.editCommunity(role) ? (
            <CommunityAccessSheet
              communityId={community.id}
              discoverability={discoverabilityOf(
                details.data?.discoverability ?? community.discoverability,
              )}
              joinPolicy={joinPolicyOf(details.data?.join_policy ?? community.join_policy)}
              publishPolicy={publishPolicyOf(rights.data?.policy)}
            />
          ) : null}
        </GlassCard>

        {/* Danger zone: only the owner can delete, and the backend enforces it. */}
        {can.deleteCommunity(role) ? (
          <GlassCard className="border-destructive/30 mt-3 space-y-2">
            <p className="text-destructive text-sm font-semibold">{t("communityDanger.zone")}</p>
            <Button
              variant="outline"
              className="text-destructive border-destructive/40 w-full min-w-0"
              disabled={remove.isPending}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{t("communityDanger.delete")}</span>
            </Button>
          </GlassCard>
        ) : null}
      </Section>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="glass">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("communityDanger.confirmTitle", { name: community.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>{t("communityDanger.confirmBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("communityDanger.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                remove.mutate(community.id, {
                  onSuccess: () => {
                    toast.success(t("communityDanger.deleted"));
                    void navigate({ to: "/communities" });
                  },
                  onError: () => toast.error(t("communityDanger.failed")),
                })
              }
            >
              {t("communityDanger.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CommunityMembersSheet
        communityId={community.id}
        open={membersOpen}
        onOpenChange={setMembersOpen}
      />

      <CreateSheet
        open={createLauncher.open}
        onOpenChange={createLauncher.setOpen}
        initialMode={createLauncher.mode}
        requestId={createLauncher.requestId}
        presetCommunityId={createLauncher.presetCommunityId}
        presetCommunityName={createLauncher.presetCommunityName}
      />
    </div>
  );
}
