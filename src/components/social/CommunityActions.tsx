/**
 * Community card actions.
 *
 * Public communities join instantly; private ones create a pending request
 * that the owner approves from the same card. Leaving is destructive and
 * therefore hidden behind an overflow menu with a confirmation dialog.
 */
import { useState } from "react";
import { Check, ChevronRight, Clock, Lock, MoreHorizontal, Users } from "lucide-react";
import { toast } from "sonner";

import { userMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { CommunityMembersSheet } from "@/components/social/CommunityMembersSheet";
import { useAuth } from "@/hooks/useAuth";
import {
  useCommunity,
  useMyMembership,
  type CommunityDetails,
  useJoinCommunity,
  useLeaveCommunity,
  useRespondCommunityRequest,
} from "@/lib/participation";
import { cn } from "@/lib/utils";
import { useI18n, memberCountLabel } from "@/i18n";
import { categoryLabel } from "@/config/liveActivities";
import { communityAccess, joinPolicyLabel } from "@/lib/community-visibility";

export type CommunityTeaser = {
  member_count: number;
  category: string | null;
  description: string | null;
  join_policy: string;
  discoverability?: string | null;
};

export function CommunityActions({
  communityId,
  compact,
  className,
  teaser,
}: {
  communityId: string;
  /**
   * Safe facts from a discovery list, used when the community row itself is not
   * readable for this viewer (discoverable but closed community).
   */
  teaser?: CommunityTeaser;
  /** Compact mode is used inside list cards: CTA only, no meta block. */
  compact?: boolean;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const community = useCommunity(communityId, user?.id);
  const myMembership = useMyMembership(communityId, teaser ? user?.id : null);
  const join = useJoinCommunity(communityId, user?.id);
  const leave = useLeaveCommunity(communityId, user?.id);
  const respond = useRespondCommunityRequest(communityId, user?.id);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);

  if (community.isLoading) return <Skeleton className="h-11 w-full rounded-2xl" />;

  // Without a readable community row we still render the honest CTA from the
  // teaser facts plus my own membership row.
  const data: CommunityDetails | null =
    community.data ??
    (teaser
      ? {
          id: communityId,
          name: "",
          description: teaser.description,
          category: teaser.category,
          city: null,
          visibility: teaser.join_policy === "open" ? "public" : "private",
          discoverability: teaser.discoverability ?? "visible_in_city",
          join_policy: teaser.join_policy,
          member_count: teaser.member_count,
          owner_id: "",
          owner: null,
          mine: myMembership.data ?? null,
          myRole: null,
          isOwner: false,
          requests: [],
        }
      : null);
  if (!data) return null;

  const access = communityAccess(data);
  const isPrivate = access.contentVisibility !== "public";
  const inviteOnly = access.joinPolicy === "invite_only";
  // Owners and members already read their standing on the CTA below — repeating
  // it above would be the same sentence twice on one card.
  // Open communities say everything through the Join CTA — an extra
  // "open community" line above it is noise on a discovery card.
  const status =
    data.isOwner || data.mine === "member" || access.joinPolicy === "open"
      ? null
      : data.mine === "pending"
        ? t("communityActions.k1")
        : joinPolicyLabel[access.joinPolicy];

  return (
    <div className={cn(compact ? "space-y-2" : "space-y-3", className)}>
      {status ? <p className="text-[0.68rem] text-muted-foreground">{status}</p> : null}

      {!compact ? (
        <div className="grid gap-1.5 text-xs text-muted-foreground">
          <button
            type="button"
            onClick={() => setMembersOpen(true)}
            className="flex items-center gap-2 text-left"
          >
            <Users className="size-3.5 text-social" aria-hidden />
            <span className="underline-offset-2 hover:underline">
              {memberCountLabel(data.member_count, locale)}
            </span>
            {data.category ? <span>· {categoryLabel(data.category)}</span> : null}
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
          {isPrivate ? (
            <span className="flex items-center gap-2">
              <Lock className="size-3.5 text-social" aria-hidden />
              {joinPolicyLabel[access.joinPolicy]}
            </span>
          ) : null}
          {data.owner ? (
            <span className="flex items-center gap-2">
              <Check className="size-3.5 text-social" aria-hidden />{" "}
              {t("sys.organizerNamed", {
                name: data.owner.display_name ?? t("communityActions.k4"),
              })}
            </span>
          ) : null}
          {data.description ? (
            <p className="text-sm text-muted-foreground">{data.description}</p>
          ) : null}
        </div>
      ) : null}

      {/*
        Status is NOT an action. A community page already shows Owner / Host /
        Member as a badge, so a full-width disabled "You manage" button below it
        would be the same sentence twice. Owners get no CTA at all; a member
        keeps only the destructive Leave, behind the overflow.
      */}
      {data.isOwner ? null : data.mine === "member" ? (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="glass" size="icon" aria-label={t("communityActions.k5")}>
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass">
              <DropdownMenuItem className="text-destructive" onSelect={() => setConfirmLeave(true)}>
                {t("ui.k61")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : data.mine === "pending" ? (
        <Button variant="glass" size={compact ? "sm" : "default"} className="w-full min-w-0" disabled>
          <Clock className="size-4 shrink-0" />
          <span className="truncate">{t("access.ctaRequested")}</span>
        </Button>
      ) : inviteOnly ? (
        // Never render a Join button the server would reject.
        <Button variant="glass" size={compact ? "sm" : "default"} className="w-full min-w-0" disabled>
          <Lock className="size-4 shrink-0" />
          <span className="truncate">{t("access.ctaInviteRequired")}</span>
        </Button>
      ) : (
        <Button
          variant="community"
          size={compact ? "sm" : "default"}
          className="w-full min-w-0"
          disabled={join.isPending}
          onClick={() =>
            join.mutate(undefined, {
              onSuccess: (result) =>
                toast.success(
                  result === "pending" ? t("communityActions.k6") : t("communityActions.k7"),
                ),
              onError: (error: Error) => toast.error(userMessage(error)),
            })
          }
        >
          <Users className="size-4 shrink-0" />
          <span className="truncate">
            {join.isPending
              ? t("communityActions.k8")
              : access.joinPolicy === "approval_required"
                ? t("access.ctaRequest")
                : t("access.ctaJoin")}
          </span>
        </Button>
      )}

      {/*
        Request management is a management surface, never a discovery card: a
        map/Discover community card must not expand into Accept/Decline rows.
      */}
      {!compact && data.isOwner && data.requests.length ? (
        <div className="glass space-y-2 rounded-2xl p-3">
          <p className="text-[0.68rem] font-semibold">{t("communityActions.k15")}</p>
          {data.requests.map((request) => (
            <div key={request.user_id} className="flex items-center gap-2">
              <span className="bg-social/15 text-social grid size-7 shrink-0 place-items-center overflow-hidden rounded-full text-[0.6rem]">
                {request.avatar ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={request.avatar}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  (request.display_name ?? "?").slice(0, 1).toUpperCase()
                )}
              </span>
              <p className="min-w-0 flex-1 truncate text-xs">
                {request.display_name ?? t("communityActions.k11")}
              </p>
              <Button
                size="sm"
                variant="social"
                disabled={respond.isPending}
                onClick={() =>
                  respond.mutate(
                    { member: request.user_id, accept: true },
                    { onSuccess: () => toast.success(t("communityActions.k12")) },
                  )
                }
              >
                {t("ui.k63")}
              </Button>
              <Button
                size="sm"
                variant="glass"
                disabled={respond.isPending}
                onClick={() =>
                  respond.mutate(
                    { member: request.user_id, accept: false },
                    { onSuccess: () => toast.success(t("communityActions.k13")) },
                  )
                }
              >
                {t("ui.k64")}
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      <CommunityMembersSheet
        communityId={communityId}
        open={membersOpen}
        onOpenChange={setMembersOpen}
      />

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent className="glass">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("communityActions.k16")}</AlertDialogTitle>
            <AlertDialogDescription>{t("ui.k65")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("agendaEventCard.k12")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                leave.mutate(undefined, {
                  onSuccess: () => toast.success(t("communityActions.k14")),
                  onError: (error: Error) => toast.error(userMessage(error)),
                })
              }
            >
              {t("ui.k66")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
