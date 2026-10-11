/**
 * Signed-out preview of a public event.
 *
 * Crawlers get metadata from the route `head()`; humans get the event facts
 * plus a single Join CTA that routes through auth and comes straight back.
 */
import { Link } from "@tanstack/react-router";
import { CalendarDays, MapPin, Users } from "lucide-react";

import { BrandLockup } from "@/components/brand/BrandMark";
import { ShareEventButton } from "@/components/social/ShareEventButton";
import { EventPaymentPanel } from "@/components/social/EventPaymentPanel";
import { Button } from "@/components/ui/button";
import { GlassCard, Section } from "@/components/ui/section";
import { StatusBadge } from "@/components/ui/status-badge";
import { useI18n } from "@/i18n";
import type { PublicEventCard } from "@/lib/event-share.functions";
import { eventShareCardUrl, formatShareWhen } from "@/lib/share";

export function PublicEventView({
  event,
  eventId,
}: {
  event: PublicEventCard | null;
  eventId: string;
}) {
  const { t, locale } = useI18n();

  return (
    <div className="after-dark mx-auto min-h-[100dvh] w-full max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16">
      <header className="mb-4 flex items-center justify-between gap-3">
        <Link to="/" aria-label="LiveSocial">
          <BrandLockup />
        </Link>
        {event ? <ShareEventButton event={event} withLabel={false} /> : null}
      </header>

      {!event ? (
        <GlassCard className="space-y-4">
          <h1 className="text-lg font-semibold">{t("eventPage.unavailableTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("eventPage.unavailableBody")}</p>
          <Button variant="live" className="w-full" asChild>
            <Link to="/">{t("eventPage.openMap")}</Link>
          </Button>
        </GlassCard>
      ) : (
        <>
          <img
            src={eventShareCardUrl(event.id)}
            alt={event.name}
            className="mb-4 w-full rounded-3xl"
          />
          <h1 className="text-xl font-semibold">{event.name}</h1>

          <div className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <CalendarDays className="text-social size-4" aria-hidden />
              {formatShareWhen(event.starts_at, locale)}
            </span>
            <span className="flex items-center gap-2">
              <MapPin className="text-social size-4" aria-hidden />
              {[event.place, event.city].filter(Boolean).join(" · ")}
            </span>
            <span className="flex items-center gap-2">
              <Users className="text-social size-4" aria-hidden />
              {t("eventPage.going", { count: event.going })}
              {event.capacity ? ` / ${event.capacity}` : ""}
            </span>
          </div>

          {event.host_name ? (
            <div className="mt-3">
              <StatusBadge>{t("eventPage.host", { name: event.host_name })}</StatusBadge>
            </div>
          ) : null}

          {event.description ? (
            <Section title={t("eventPage.about")}>
              <GlassCard>
                <p className="text-sm text-muted-foreground">{event.description}</p>
              </GlassCard>
            </Section>
          ) : null}

          <Section title={t("eventPage.joinTitle")}>
            <EventPaymentPanel eventId={eventId} />
            <GlassCard className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("eventPage.joinBody")}</p>
              <Button variant="live" className="w-full" asChild>
                <Link to="/auth" search={{ redirect: `/event/${eventId}` }}>
                  {t("eventPage.joinCta")}
                </Link>
              </Button>
              <ShareEventButton event={event} className="w-full" />
            </GlassCard>
          </Section>
        </>
      )}
    </div>
  );
}
