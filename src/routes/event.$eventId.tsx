/**
 * Public event page — the destination of every shared event link.
 *
 * The loader runs on the server, so link previews (Telegram, WhatsApp, X,
 * iMessage, LinkedIn) get real Open Graph metadata for public events. Signed-in
 * users see the full interactive details; visitors see the public card plus a
 * Join CTA that returns here after auth.
 */
import { createFileRoute } from "@tanstack/react-router";

import { EventDetails } from "@/components/social/EventDetails";
import { PublicEventView } from "@/components/social/PublicEventView";
import { useAuth } from "@/hooks/useAuth";
import { getPublicEvent } from "@/lib/event-share.functions";
import { EVENT_OG_IMAGE, PUBLIC_SITE_URL, eventShareCardUrl } from "@/lib/share";
import { useI18n, translate, getLocale, intlLocale } from "@/i18n";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/event/$eventId")({
  loader: async ({ params }) => {
    if (!UUID.test(params.eventId)) return { event: null };
    const event = await getPublicEvent({ data: { eventId: params.eventId } });
    return { event };
  },
  head: ({ params, loaderData }) => {
    const url = `${PUBLIC_SITE_URL}/event/${params.eventId}`;
    const event = loaderData?.event ?? null;

    if (!event) {
      return {
        meta: [
          { title: translate(getLocale(), "eventEventid.k1") },
          {
            name: "description",
            content: translate(getLocale(), "eventEventid.k2"),
          },
          { name: "robots", content: "noindex" },
          { property: "og:title", content: "LiveSocial" },
          { property: "og:type", content: "website" },
          { property: "og:url", content: url },
          { property: "og:image", content: EVENT_OG_IMAGE },
          { name: "twitter:card", content: "summary_large_image" },
          { name: "twitter:image", content: EVENT_OG_IMAGE },
        ],
        links: [{ rel: "canonical", href: url }],
      };
    }

    const when = new Intl.DateTimeFormat(intlLocale[getLocale()], {
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(event.starts_at));
    const where = [event.place, event.city].filter(Boolean).join(", ");
    const title = `${event.name} — LiveSocial`;
    const description = [
      when,
      where,
      translate(getLocale(), "sys.goingCount", { count: event.going }),
    ]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 158);
    const cardImage = eventShareCardUrl(params.eventId, true);

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        { property: "og:image", content: cardImage },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: cardImage },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Event",
            name: event.name,
            startDate: event.starts_at,
            description: event.description ?? description,
            url,
            image: cardImage,
            eventStatus: "https://schema.org/EventScheduled",
            eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
            location: {
              "@type": "Place",
              name: event.place ?? event.city ?? "LiveSocial",
              address: where,
            },
            organizer: event.host_name
              ? { "@type": "Person", name: event.host_name }
              : { "@type": "Organization", name: "LiveSocial" },
          }),
        },
      ],
    };
  },
  component: EventRoute,
});

function EventRoute() {
  const { eventId } = Route.useParams();
  const { event } = Route.useLoaderData();
  const { session, loading } = useAuth();

  // Signed-in users get the full interactive view (including invite-only events).
  if (session) return <EventDetails eventId={eventId} />;
  if (loading && !event) return null;
  return <PublicEventView event={event} eventId={eventId} />;
}
