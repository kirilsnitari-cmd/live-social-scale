/**
 * External event detail — honest by construction.
 *
 * It looks like a LiveSocial card but never pretends to be one: no host, no
 * RSVP, no chat. It always names the source and links to the official page,
 * and offers only actions we can honestly support (Directions, Share,
 * Add to calendar).
 */
import { CalendarClock, ExternalLink, MapPin, Ticket } from "lucide-react";

import { AddToCalendar } from "@/components/social/AddToCalendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { externalCategoryLabel } from "@/config/externalCategories";
import {
  externalPriceLabel,
  externalSourceLabel,
  externalWhere,
  type ExternalEvent,
} from "@/lib/external-events";
import { useI18n, intlLocale, getLocale } from "@/i18n";

export function ExternalEventDetails({ event }: { event: ExternalEvent }) {
  const { t } = useI18n();
  const where = externalWhere(event);
  const price = externalPriceLabel(event, t("external.free"));

  const when = new Intl.DateTimeFormat(intlLocale[getLocale()], {
    day: "numeric",
    month: "long",
    ...(event.isAllDay ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(new Date(event.starts_at));

  return (
    <div className="space-y-4">
      {event.imageUrl ? (
        <div className="overflow-hidden rounded-2xl">
          <img
            src={event.imageUrl}
            alt={event.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-40 w-full object-cover"
          />
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{t("external.badge")}</Badge>
          <Badge variant="outline">{externalCategoryLabel(event.category)}</Badge>
          {price ? <Badge variant="outline">{price}</Badge> : null}
        </div>
        <h1 className="text-xl font-semibold leading-tight">{event.title}</h1>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarClock className="size-4 shrink-0" aria-hidden />
          {event.isAllDay ? t("external.allDay", { when }) : when}
        </p>
        {where ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {where}
          </p>
        ) : null}
      </div>

      {event.description ? (
        <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
          {event.description}
        </p>
      ) : null}

      <div className="rounded-2xl border border-border/60 bg-muted/30 p-3 text-sm">
        <p className="text-muted-foreground">
          {t("external.attribution", { source: externalSourceLabel(event.source) })}
        </p>
        <Button asChild variant="link" className="h-auto px-0">
          <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">
            <ExternalLink className="mr-1 size-4" aria-hidden />
            {t("external.official")}
          </a>
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {event.lat != null && event.lng != null ? (
          <Button asChild variant="outline" size="sm">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${event.lat},${event.lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MapPin className="mr-1 size-4" aria-hidden />
              {t("external.directions")}
            </a>
          </Button>
        ) : null}
        <AddToCalendar
          uid={`external-${event.id}`}
          variant="outline"
          size="sm"
          payload={{
            title: event.title,
            start: event.starts_at,
            end: event.ends_at,
            location: where || null,
            url: event.sourceUrl,
          }}
        />
        {price ? null : (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Ticket className="size-3.5" aria-hidden />
            {t("external.priceUnknown")}
          </span>
        )}
      </div>
    </div>
  );
}
