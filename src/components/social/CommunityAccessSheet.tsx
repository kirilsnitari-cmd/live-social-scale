/**
 * Manager-facing access settings: the same two independent choices the create
 * wizard offers. Discoverability only decides whether outsiders can *find* the
 * community; the join policy decides how they become members. Authorization is
 * enforced by RLS (owner-only update) — this sheet just hides the control.
 */
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Chip, Field } from "@/components/create/primitives";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { supabase } from "@/integrations/supabase/client";
import { getLocale, useI18n } from "@/i18n";
import { useRouter } from "@tanstack/react-router";
import type { Discoverability, JoinPolicy } from "@/lib/community-visibility";
import type { EventPublishPolicy } from "@/lib/community-publishing";

/** Copy for the publishing-permission control (RU/EN, same tone as access). */
function publishCopy() {
  const ru = getLocale().startsWith("ru");
  return ru
    ? {
        question: "Кто может публиковать события?",
        managers: "Владелец и модераторы",
        approved: "Одобренные участники",
        all: "Все участники — с модерацией",
        hint: "Заявки участников попадают на модерацию и не видны на карте и в обзоре до одобрения.",
      }
    : {
        question: "Who can publish events?",
        managers: "Owner and moderators",
        approved: "Approved members",
        all: "All members — with moderation",
        hint: "Member submissions go to moderation and stay hidden from Map and Overview until approved.",
      };
}

export function CommunityAccessSheet({
  communityId,
  discoverability,
  joinPolicy,
  publishPolicy,
}: {
  communityId: string;
  discoverability: Discoverability;
  joinPolicy: JoinPolicy;
  publishPolicy: EventPublishPolicy;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const publish = publishCopy();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState<Discoverability>(discoverability);
  const [join, setJoin] = useState<JoinPolicy>(joinPolicy);
  const [policy, setPolicy] = useState<EventPublishPolicy>(publishPolicy);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("communities")
        .update({ discoverability: find, join_policy: join, event_publish_policy: policy })
        .eq("id", communityId);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(t("access.saved"));
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["community", communityId] });
      void queryClient.invalidateQueries({ queryKey: ["communities"] });
      void router.invalidate();
    },
    onError: () => toast.error(t("access.failed")),
  });

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="glass" className="w-full">
          <KeyRound className="size-4" aria-hidden />
          {t("access.manageOpen")}
        </Button>
      </DrawerTrigger>
      <DrawerContent className="glass mx-auto max-w-lg rounded-t-[2rem] border-border px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <DrawerHeader className="px-0 text-left">
          <DrawerTitle className="text-base">{t("access.manageTitle")}</DrawerTitle>
          <DrawerDescription>{t("access.title")}</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 pb-2">
          <AccessChoices find={find} join={join} onFind={setFind} onJoin={setJoin} />
          {/* Publishing permission: default stays owner + moderators only. */}
          <Field label={publish.question} hint={publish.hint}>
            <div className="flex flex-wrap gap-2">
              <Chip
                accent="social"
                active={policy === "managers_only"}
                onClick={() => setPolicy("managers_only")}
              >
                {publish.managers}
              </Chip>
              <Chip
                accent="social"
                active={policy === "approved_members"}
                onClick={() => setPolicy("approved_members")}
              >
                {publish.approved}
              </Chip>
              <Chip
                accent="social"
                active={policy === "all_members_moderated"}
                onClick={() => setPolicy("all_members_moderated")}
              >
                {publish.all}
              </Chip>
            </div>
          </Field>
          <Button
            variant="social"
            className="w-full"
            disabled={save.isPending}
            onClick={() => save.mutate()}
          >
            {t("access.save")}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** Shared control pair, reused by the create wizard. */
export function AccessChoices({
  find,
  join,
  onFind,
  onJoin,
}: {
  find: Discoverability;
  join: JoinPolicy;
  onFind: (next: Discoverability) => void;
  onJoin: (next: JoinPolicy) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <Field label={t("access.findQ")}>
        <div className="flex flex-wrap gap-2">
          <Chip
            accent="social"
            active={find === "visible_in_city"}
            onClick={() => onFind("visible_in_city")}
          >
            {t("access.visibleInCity")}
          </Chip>
          <Chip active={find === "only_by_link"} onClick={() => onFind("only_by_link")}>
            {t("access.onlyByLink")}
          </Chip>
        </div>
      </Field>
      <Field label={t("access.joinQ")}>
        <div className="flex flex-wrap gap-2">
          <Chip accent="social" active={join === "open"} onClick={() => onJoin("open")}>
            {t("access.joinOpen")}
          </Chip>
          <Chip
            accent="social"
            active={join === "approval_required"}
            onClick={() => onJoin("approval_required")}
          >
            {t("access.joinApproval")}
          </Chip>
          <Chip
            accent="social"
            active={join === "invite_only"}
            onClick={() => onJoin("invite_only")}
          >
            {t("access.joinInvite")}
          </Chip>
        </div>
      </Field>
    </div>
  );
}
