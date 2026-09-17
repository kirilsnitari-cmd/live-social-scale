/**
 * Moderation area for a community's event submissions.
 *
 * Pending, draft and recently rejected rows in one list — RLS already hides
 * them from everyone except the community's managers and the person who
 * submitted them, so nothing here can leak an unapproved event to the map,
 * Overview or the public schedule.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { EntityRow, EntityThumb } from "@/components/ui/entity";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { getLocale, useI18n } from "@/i18n";
import { formatShareWhen } from "@/lib/share";
import { useCommunityReviewQueue, useReviewEvent } from "@/lib/community-publishing";

function copy() {
  const ru = getLocale().startsWith("ru");
  return ru
    ? {
        title: "Модерация событий",
        empty: "Заявок на модерацию нет.",
        pending: "Ждёт решения",
        draft: "Черновик",
        rejected: "Отклонено",
        by: "Отправил",
        approve: "Одобрить",
        reject: "Отклонить",
        reasonPlaceholder: "Причина (необязательно)",
        approved: "Событие опубликовано.",
        rejectedDone: "Событие отклонено.",
        failed: "Не удалось сохранить решение.",
        editHint: "Открыть и отредактировать",
        hidden: "Не видно на карте и в обзоре до одобрения",
      }
    : {
        title: "Event moderation",
        empty: "Nothing is waiting for review.",
        pending: "Waiting for review",
        draft: "Draft",
        rejected: "Rejected",
        by: "Submitted by",
        approve: "Approve",
        reject: "Reject",
        reasonPlaceholder: "Reason (optional)",
        approved: "Event published.",
        rejectedDone: "Event rejected.",
        failed: "Could not save that decision.",
        editHint: "Open and edit",
        hidden: "Hidden from Map and Overview until approved",
      };
}

export function CommunityModeration({ communityId }: { communityId: string }) {
  const { locale } = useI18n();
  const text = copy();
  const queue = useCommunityReviewQueue(communityId);
  const review = useReviewEvent(communityId);
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const rows = queue.data ?? [];

  return (
    <Section title={text.title} hint={rows.length ? String(rows.length) : undefined}>
      <div className="grid gap-2.5">
        {queue.isLoading && !rows.length ? <Skeleton className="h-20 w-full rounded-2xl" /> : null}
        {!queue.isLoading && !rows.length ? (
          <p className="text-sm text-muted-foreground">{text.empty}</p>
        ) : null}

        {rows.map((row) => (
          <GlassCard key={row.id} className="space-y-2.5 p-3">
            <Link to="/event/$eventId" params={{ eventId: row.id }} className="block">
              <EntityRow
                media={<EntityThumb src={row.cover_src} kind="event" accent="social" />}
                title={row.name}
                meta={
                  <>
                    <span className="text-foreground/80 font-medium">
                      {formatShareWhen(row.starts_at, locale)}
                    </span>
                    {[row.place, row.city].filter(Boolean).length
                      ? ` · ${[row.place, row.city].filter(Boolean).join(" · ")}`
                      : null}
                  </>
                }
                detail={
                  <span className="text-xs text-muted-foreground">
                    {row.submitter_name ? `${text.by}: ${row.submitter_name}` : text.hidden}
                  </span>
                }
                right={<ChevronRight className="size-4 text-muted-foreground" aria-hidden />}
              />
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone={
                  row.review_status === "rejected"
                    ? "danger"
                    : row.review_status === "draft"
                      ? "neutral"
                      : "warning"
                }
              >
                {row.review_status === "rejected"
                  ? text.rejected
                  : row.review_status === "draft"
                    ? text.draft
                    : text.pending}
              </StatusBadge>
              {row.review_reason ? (
                <span className="min-w-0 truncate text-xs text-muted-foreground">
                  {row.review_reason}
                </span>
              ) : null}
            </div>

            {reasonFor === row.id ? (
              <Input
                value={reason}
                maxLength={280}
                autoFocus
                placeholder={text.reasonPlaceholder}
                onChange={(event) => setReason(event.target.value)}
              />
            ) : null}

            <div className="flex flex-wrap gap-2">
              {row.review_status !== "approved" ? (
                <Button
                  variant="social"
                  size="sm"
                  className="min-w-0 flex-1"
                  disabled={review.isPending}
                  onClick={() =>
                    review.mutate(
                      { eventId: row.id, decision: "approved" },
                      {
                        onSuccess: () => {
                          setReasonFor(null);
                          setReason("");
                          toast.success(text.approved);
                        },
                        onError: () => toast.error(text.failed),
                      },
                    )
                  }
                >
                  <Check className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{text.approve}</span>
                </Button>
              ) : null}
              {row.review_status !== "rejected" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-w-0 flex-1"
                  disabled={review.isPending}
                  onClick={() => {
                    if (reasonFor !== row.id) {
                      setReasonFor(row.id);
                      setReason("");
                      return;
                    }
                    review.mutate(
                      { eventId: row.id, decision: "rejected", reason },
                      {
                        onSuccess: () => {
                          setReasonFor(null);
                          setReason("");
                          toast.success(text.rejectedDone);
                        },
                        onError: () => toast.error(text.failed),
                      },
                    );
                  }}
                >
                  <X className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{text.reject}</span>
                </Button>
              ) : null}
            </div>
          </GlassCard>
        ))}

        <p className="inline-flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
          {text.hidden}
        </p>
      </div>
    </Section>
  );
}
