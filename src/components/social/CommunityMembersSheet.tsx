/**
 * Community member list.
 *
 * Opened from the t("communityMembersSheet.k1") row of a community card. It shows only
 * approved members — the same rows the `member_count` trigger counts — with
 * the owner first, then admins, then everyone else. Visibility is enforced by
 * RLS, so a private community simply returns nothing for outsiders and the
 * empty state explains it. No private data (email, coordinates) is read here.
 */
import { Link } from "@tanstack/react-router";
import { ChevronRight, Users } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { useCommunityMembers, type CommunityMemberRole } from "@/lib/participation";
import { useI18n, type TranslateFn } from "@/i18n";

const roleLabel = (t: TranslateFn): Record<CommunityMemberRole, string> => ({
  owner: t("communityMembersSheet.k2"),
  admin: t("communityMembersSheet.k3"),
  member: t("communityActions.k11"),
});

export function CommunityMembersSheet({
  communityId,
  open,
  onOpenChange,
}: {
  communityId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const members = useCommunityMembers(communityId, open);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <DrawerHeader className="px-0 text-left">
          <DrawerTitle className="flex items-center gap-2 text-base">
            <Users className="text-social size-4" aria-hidden /> Участники
          </DrawerTitle>
          <DrawerDescription>
            {members.data
              ? t("communityMembersSheet.k5", { count: members.data.length })
              : t("communityMembersSheet.k6")}
          </DrawerDescription>
        </DrawerHeader>

        <div className="max-h-[60vh] space-y-2 overflow-y-auto pb-2">
          {members.isLoading
            ? Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-2xl" />
              ))
            : null}

          {members.isError ? (
            <p className="text-sm text-destructive">
              Не удалось загрузить участников. Попробуйте снова.
            </p>
          ) : null}

          {!members.isLoading && !members.isError && !members.data?.length ? (
            <p className="text-sm text-muted-foreground">
              Список участников пока недоступен — в закрытом сообществе его видят только участники.
            </p>
          ) : null}

          {(members.data ?? []).map((member) => (
            <Link
              key={member.user_id}
              to="/person/$personId"
              params={{ personId: member.user_id }}
              onClick={() => onOpenChange(false)}
              className="glass flex items-center gap-3 rounded-2xl p-3"
            >
              <span className="bg-social/15 text-social grid size-9 shrink-0 place-items-center overflow-hidden rounded-full text-xs">
                {member.avatar ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    src={member.avatar}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  (member.display_name ?? "?").slice(0, 1).toUpperCase()
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {member.display_name ?? t("communityActions.k11")}
                </span>
                <span className="block text-[0.68rem] text-muted-foreground">
                  {roleLabel(t)[member.role]}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
