import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Share2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, intlLocale } from "@/i18n";
import { communityShareUrl, type ShareableCommunity } from "@/lib/share";
import { dayKey, scheduleLink, useCommunitySchedule } from "@/lib/community-schedule";
import { formatPrice } from "@/lib/payment-links";

export function ShareScheduleButton({ community }: { community: ShareableCommunity }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="glass"
      size="sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const url = scheduleLink(communityShareUrl(community));
        try {
          if (navigator.share) {
            try {
              await navigator.share({
                title: t("schedule.shareTitle", { name: community.name }),
                text: t("schedule.shareBody"),
                url,
              });
              return;
            } catch (error) {
              if (error instanceof Error && error.name === "AbortError") return;
            }
          }
          await navigator.clipboard.writeText(url);
          toast.success(t("schedule.copied"));
        } catch {
          toast.error(t("schedule.shareFailed"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Share2 className="size-4" aria-hidden />
      {t("schedule.share")}
    </Button>
  );
}

export function CommunitySchedule({ community }: { community: ShareableCommunity }) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const query = useCommunitySchedule(community.id, user?.id);
  const [all, setAll] = useState(false);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + 7);
  cutoff.setHours(0, 0, 0, 0);
  const rows = query.data ?? [];
  const visible = all ? rows : rows.filter((e) => Date.parse(e.starts_at) < cutoff.getTime());
  const groups = new Map<string, typeof rows>();
  for (const event of visible) {
    const key = dayKey(event.starts_at, tz);
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  const clock = (iso: string) =>
    new Intl.DateTimeFormat(intlLocale[locale], { hour: "2-digit", minute: "2-digit" }).format(
      new Date(iso),
    );
  return (
    <div id="community-schedule" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {t(all ? "schedule.upcoming" : "schedule.week")}
        </p>
        <ShareScheduleButton community={community} />
      </div>
      <p className="text-xs text-muted-foreground">{t("schedule.timeZone", { zone: tz })}</p>
      {query.isLoading ? (
        <p role="status" className="text-sm">
          {t("schedule.loading")}
        </p>
      ) : query.isError ? (
        <GlassCard>
          <p className="text-sm">{t("schedule.failed")}</p>
          <Button variant="glass" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </GlassCard>
      ) : !visible.length ? (
        <p className="text-sm text-muted-foreground">
          {t(rows.length ? "schedule.noWeek" : "schedule.empty")}
        </p>
      ) : null}
      {[...groups.entries()].map(([key, events]) => (
        <div key={key} className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {new Intl.DateTimeFormat(intlLocale[locale], {
              weekday: "long",
              day: "numeric",
              month: "long",
            }).format(new Date(events[0].starts_at))}
          </h3>
          {events.map((event) => (
            <GlassCard key={event.id} className="space-y-2">
              <p className="text-lg font-semibold tabular-nums">
                {clock(event.starts_at)}
                {event.ends_at && dayKey(event.ends_at, tz) === key
                  ? ` — ${clock(event.ends_at)}`
                  : ""}
              </p>
              <h4 className="text-base font-semibold break-words">{event.name}</h4>
              <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                {[event.place, event.city].filter(Boolean).join(" · ")}
              </p>
              <p className="text-sm">
                {event.amount_cents !== null ? formatPrice(event.amount_cents, locale) : null}
                {event.amount_cents !== null ? " · " : ""}
                {event.going === null
                  ? t("schedule.availability")
                  : event.capacity !== null
                    ? t("schedule.spots", { count: Math.max(0, event.capacity - event.going) })
                    : t("schedule.going", { count: event.going })}
              </p>
              <Button variant={event.mine ? "glass" : "live"} className="w-full" asChild>
                <Link to="/event/$eventId" params={{ eventId: event.id }}>
                  {t(
                    event.mine
                      ? "schedule.booked"
                      : event.capacity !== null &&
                          event.going !== null &&
                          event.going >= event.capacity
                        ? "schedule.full"
                        : "schedule.book",
                  )}
                </Link>
              </Button>
            </GlassCard>
          ))}
        </div>
      ))}
      {!all && rows.length > visible.length ? (
        <Button variant="glass" className="w-full" onClick={() => setAll(true)}>
          {t("schedule.more")}
        </Button>
      ) : null}
      {all && rows.length >= 50 ? (
        <p className="text-xs text-muted-foreground">{t("schedule.limit")}</p>
      ) : null}
    </div>
  );
}
