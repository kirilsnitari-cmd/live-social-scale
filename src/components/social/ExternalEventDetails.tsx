/**
 * External event detail — honest by construction.
 *
 * It looks like a LiveSocial card but never pretends to be one: no host, no
 * RSVP, no chat. It always names the source and links to the official page,
 * and offers only actions we can honestly support (Directions, Share,
 * Add to calendar).
 */
import { useState } from "react";
import { CalendarClock, Check, ExternalLink, Heart, MapPin, Ticket, Users } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

import { EventCompanies } from "@/components/social/EventCompanies";
import { AddToCalendar } from "@/components/social/AddToCalendar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { externalCategoryLabel } from "@/config/externalCategories";
import {
  externalPriceLabel,
  externalSourceLabel,
  externalWhere,
  useExternalEventIntent,
  useSetExternalEventIntent,
  type ExternalEventIntent,
  type ExternalEvent,
} from "@/lib/external-events";
import { useI18n, intlLocale, getLocale } from "@/i18n";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

export function ExternalEventDetails({ event }: { event: ExternalEvent }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const intent = useExternalEventIntent(event.id, user?.id ?? null);
  const setIntent = useSetExternalEventIntent(event, user?.id ?? null);
  const where = externalWhere(event);
  const price = externalPriceLabel(event, t("external.free"));

  const when = new Intl.DateTimeFormat(intlLocale[getLocale()], {
    day: "numeric",
    month: "long",
    ...(event.isAllDay ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(new Date(event.starts_at));

  const chooseIntent = (next: Exclude<ExternalEventIntent, null>) => {
    if (!user) {
      void navigate({ to: "/auth", search: { redirect: `/x/${event.id}` } });
      return;
    }
    setIntent.mutate(intent.data === next ? null : next);
  };

  // A city-centre fallback position is not a venue: route to the written
  // address instead of sending someone to an approximate pin.
  const directionsDestination =
    event.lat != null && event.lng != null && event.coordPrecision !== "city"
      ? `${event.lat},${event.lng}`
      : externalWhere(event) || null;

  return (
    <div className="min-w-0 space-y-3">
      {event.imageUrl ? (
        <div className="overflow-hidden rounded-2xl">
          <img
            src={event.imageUrl}
            alt={event.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-28 w-full object-cover sm:h-40"
          />
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{t("external.badge")}</Badge>
          <Badge variant="outline">{externalCategoryLabel(event.category)}</Badge>
          {price ? <Badge variant="outline">{price}</Badge> : null}
        </div>
        <h1 className="line-clamp-3 break-words text-lg font-semibold leading-tight sm:text-xl">
          {event.title}
        </h1>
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
        <div>
          <p
            className={cn(
              "whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground",
              !expanded && "line-clamp-3",
            )}
          >
            {event.description}
          </p>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto px-0 py-1"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? t("external.less") : t("external.more")}
          </Button>
        </div>
      ) : null}

      <EventCompanies key={event.id} event={event} />

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant={intent.data === "interested" ? "default" : "outline"}
          size="sm"
          disabled={setIntent.isPending || (Boolean(user) && intent.isLoading)}
          onClick={() => chooseIntent("interested")}
        >
          {intent.data === "interested" ? <Check aria-hidden /> : <Heart aria-hidden />}
          <span className="truncate">{t("external.interested")}</span>
          {event.interestedCount ? (
            <span className="opacity-70">{event.interestedCount}</span>
          ) : null}
        </Button>
        <Button
          type="button"
          variant={intent.data === "going" ? "social" : "outline"}
          size="sm"
          disabled={setIntent.isPending || (Boolean(user) && intent.isLoading)}
          onClick={() => chooseIntent("going")}
        >
          {intent.data === "going" ? <Check aria-hidden /> : <Users aria-hidden />}
          <span className="truncate">{t("external.going")}</span>
          {event.goingCount ? <span className="opacity-70">{event.goingCount}</span> : null}
        </Button>
      </div>
      <p className="text-[0.68rem] leading-snug text-muted-foreground">
        {t("external.intentNote")}
      </p>

      <div className="grid min-w-0 grid-cols-2 gap-2">
        {directionsDestination ? (
          <Button asChild variant="outline" size="sm" className="min-w-0">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(directionsDestination)}`}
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
          className="min-w-0"
          payload={{
            title: event.title,
            start: event.starts_at,
            end: event.ends_at,
            location: where || null,
            url: event.sourceUrl,
          }}
        />
      </div>

      {price ? null : (
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Ticket className="size-3.5" aria-hidden />
          {t("external.priceUnknown")}
        </span>
      )}

      <div className="rounded-2xl border border-border/60 bg-muted/30 p-3 text-sm">
        <p className="text-muted-foreground">
          {t("external.attribution", {
            source: externalSourceLabel(event.source),
          })}
        </p>
        <Button asChild variant="link" className="h-auto px-0">
          <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">
            <ExternalLink className="mr-1 size-4" aria-hidden />
            {t("external.official")} ↗
          </a>
        </Button>
      </div>
    </div>
  );
}
