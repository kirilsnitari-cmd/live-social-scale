import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Repeat2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GlassCard } from "@/components/ui/section";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { intlLocale, useI18n } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { dayKey } from "@/lib/community-schedule-links";
import { formatPrice } from "@/lib/payment-links";

type Plan = {
  revision: string;
  slots: { starts_at: string; ends_at: string }[];
  name: string;
  community_id: string;
  amount_cents: number | null;
  payment_url: string | null;
  method: string | null;
  recipient: string | null;
  instructions: string | null;
};

/** Repeat a saved class; the server plans dates and copies payment terms atomically. */
export function WeeklyClasses({ sourceId, startsAt }: { sourceId: string; startsAt: string }) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [days, setDays] = useState<number[]>([new Date(startsAt).getDay()]);
  const [weeks, setWeeks] = useState(4);
  const [created, setCreated] = useState<string[] | null>(null);
  // Keep this key across uncertain network retries. Changed choices get a new key.
  const [attempt, setAttempt] = useState<{ revision: string; options: string; id: string } | null>(
    null,
  );
  const args = { p_source: sourceId, p_days: days, p_weeks: weeks, p_zone: zone };
  const options = JSON.stringify(args);
  const preview = useQuery({
    queryKey: ["weekly-classes", sourceId, user?.id, days, weeks, zone],
    enabled: Boolean(open && user && !created && days.length && weeks >= 1 && weeks <= 12),
    retry: false,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("preview_weekly_classes", args);
      if (error) throw error;
      return data as unknown as Plan;
    },
  });
  const errorCopy = (error: Error) =>
    t(
      error.message.includes("pro_required")
        ? "weekly.proRequired"
        : error.message.includes("weekly_overlap")
          ? "weekly.overlap"
          : error.message.includes("weekly_changed")
            ? "weekly.changed"
            : error.message.includes("weekly_dst_gap")
              ? "weekly.dstGap"
              : error.message.includes("weekly_limit")
                ? "weekly.limit"
                : error.message.includes("weekly_not_allowed")
                  ? "weekly.notAllowed"
                  : "weekly.failed",
    );
  const create = useMutation({
    mutationFn: async () => {
      const plan = preview.data;
      if (!plan || preview.isFetching || preview.isError) throw new Error("weekly_changed");
      const request =
        attempt?.revision === plan.revision && attempt.options === options
          ? attempt.id
          : crypto.randomUUID();
      setAttempt({ revision: plan.revision, options, id: request });
      const { data, error } = await supabase.rpc("create_weekly_classes", {
        ...args,
        p_revision: plan.revision,
        p_request: request,
      });
      if (error) throw error;
      return data ?? [];
    },
    onSuccess: async (ids) => {
      setCreated(ids);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["community"] }),
        client.invalidateQueries({ queryKey: ["events"] }),
        client.invalidateQueries({ queryKey: ["agenda"] }),
        client.invalidateQueries({ queryKey: ["map", "markers"] }),
        client.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
      toast.success(t("weekly.created", { count: ids.length }));
    },
    onError: (error: Error) => {
      toast.error(errorCopy(error));
      if (error.message.includes("weekly_changed")) void preview.refetch();
    },
  });
  const plan = preview.data;
  const format = (value: string, timeZone = zone) =>
    new Intl.DateTimeFormat(intlLocale[locale], {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "shortOffset",
    }).format(new Date(value));
  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        if (!create.isPending) setOpen(value);
      }}
    >
      <SheetTrigger asChild>
        <Button variant="glass" className="w-full">
          <Repeat2 className="size-4" aria-hidden />
          {t("weekly.action")}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92dvh] max-w-lg overflow-y-auto rounded-t-3xl px-4 pb-8"
      >
        <SheetHeader>
          <SheetTitle>{t("weekly.title")}</SheetTitle>
        </SheetHeader>
        {created ? (
          <div className="mt-4 space-y-3">
            <p role="status">{t("weekly.created", { count: created.length })}</p>
            <p className="text-sm text-muted-foreground">{t("weekly.separate")}</p>
            {plan?.community_id ? (
              <Button variant="live" asChild>
                <Link
                  to="/c/$slug"
                  params={{ slug: plan.community_id }}
                  search={{ view: "schedule" }}
                >
                  {t("weekly.viewSchedule")}
                </Link>
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">{t("weekly.hint")}</p>
            <fieldset disabled={create.isPending} className="space-y-4">
              <div>
                <Label>{t("weekly.days")}</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                    <Button
                      key={day}
                      size="sm"
                      variant={days.includes(day) ? "live" : "glass"}
                      aria-pressed={days.includes(day)}
                      onClick={() =>
                        setDays((old) =>
                          (old.includes(day) ? old.filter((d) => d !== day) : [...old, day]).sort(),
                        )
                      }
                    >
                      {new Intl.DateTimeFormat(intlLocale[locale], {
                        weekday: "short",
                        timeZone: "UTC",
                      }).format(new Date(Date.UTC(2026, 0, 4 + day)))}
                    </Button>
                  ))}
                </div>
              </div>
              <div>
                <Label htmlFor="weekly-weeks">{t("weekly.weeks")}</Label>
                <Input
                  id="weekly-weeks"
                  type="number"
                  min={1}
                  max={12}
                  value={Number.isNaN(weeks) ? "" : weeks}
                  onChange={(e) => setWeeks(e.target.valueAsNumber)}
                />
              </div>
              <div>
                <Label htmlFor="weekly-zone">{t("weekly.zone")}</Label>
                <Input
                  id="weekly-zone"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="Asia/Nicosia"
                />
                <p className="mt-1 text-xs text-muted-foreground">{t("weekly.zoneHint")}</p>
              </div>
            </fieldset>
            {preview.isFetching ? <p role="status">{t("weekly.loading")}</p> : null}
            {preview.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {errorCopy(preview.error)}
              </p>
            ) : null}
            {!days.length ? <p className="text-sm">{t("weekly.chooseDays")}</p> : null}
            {plan && !preview.isError && !preview.isFetching ? (
              <GlassCard className="space-y-3">
                <h3 className="font-semibold">{plan.name}</h3>
                <p className="text-sm">{t("weekly.preview", { count: plan.slots.length })}</p>
                {plan.amount_cents != null ? (
                  <div className="space-y-1 break-words text-sm">
                    <p>
                      {formatPrice(plan.amount_cents, locale)} · {plan.recipient}
                    </p>
                    <p>{plan.method === "on_site" ? t("weekly.onSite") : plan.payment_url}</p>
                    <p className="whitespace-pre-wrap text-muted-foreground">{plan.instructions}</p>
                  </div>
                ) : null}
                <ol className="max-h-52 space-y-2 overflow-y-auto text-sm">
                  {plan.slots.map((slot) => (
                    <li key={slot.starts_at}>
                      {format(slot.starts_at)} —{" "}
                      {dayKey(slot.starts_at, zone) !== dayKey(slot.ends_at, zone)
                        ? format(slot.ends_at)
                        : new Intl.DateTimeFormat(intlLocale[locale], {
                            timeZone: zone,
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(slot.ends_at))}
                    </li>
                  ))}
                </ol>
              </GlassCard>
            ) : null}
            <p className="text-xs text-muted-foreground">{t("weekly.separate")}</p>
            <Button
              variant="live"
              className="w-full"
              disabled={
                !plan ||
                preview.isError ||
                preview.isFetching ||
                !days.length ||
                !(weeks >= 1 && weeks <= 12) ||
                create.isPending
              }
              onClick={() => create.mutate()}
            >
              {create.isPending
                ? t("weekly.creating")
                : t("weekly.create", { count: plan?.slots.length ?? 0 })}
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
