import { createFileRoute } from "@tanstack/react-router";

import { getSeoCityEvents } from "@/lib/external-events.functions";
import { PUBLIC_SITE_URL, universalOgImageMeta } from "@/lib/share";

const CITY_BY_SLUG = {
  limassol: "Limassol",
  nicosia: "Nicosia",
  larnaca: "Larnaca",
  paphos: "Paphos",
  famagusta: "Famagusta",
  "ayia-napa": "Ayia Napa",
} as const;

type CitySlug = keyof typeof CITY_BY_SLUG;
type CityName = (typeof CITY_BY_SLUG)[CitySlug];

const CITY_COPY: Record<CityName, string> = {
  Limassol: "Discover concerts, festivals, sports, workshops and community events happening in Limassol.",
  Nicosia: "Find upcoming events, activities and communities across Nicosia.",
  Larnaca: "Explore events, things to do and local communities in Larnaca.",
  Paphos: "See upcoming cultural, social and community events in Paphos.",
  Famagusta: "Discover events and things to do across the Famagusta district.",
  "Ayia Napa": "Find upcoming parties, festivals, concerts, activities and community events in Ayia Napa.",
};

function cityFromSlug(value: string): CityName | null {
  return CITY_BY_SLUG[value.toLowerCase() as CitySlug] ?? null;
}

export const Route = createFileRoute("/events/$city")({
  loader: async ({ params }) => {
    const city = cityFromSlug(params.city);
    if (!city) return { city: null, events: [] };
    const events = await getSeoCityEvents({ data: { city } });
    return { city, events };
  },
  head: ({ params, loaderData }) => {
    const city = loaderData?.city ?? cityFromSlug(params.city);
    const slug = params.city.toLowerCase();
    const url = `${PUBLIC_SITE_URL}/events/${encodeURIComponent(slug)}`;
    if (!city) {
      return {
        meta: [
          { title: "Events in Cyprus — LiveSocial" },
          { name: "robots", content: "noindex" },
        ],
        links: [{ rel: "canonical", href: `${PUBLIC_SITE_URL}/events/limassol` }],
      };
    }

    const title = `Events in ${city} — What's On Today | LiveSocial`;
    const description = CITY_COPY[city];
    const events = loaderData?.events ?? [];
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        ...universalOgImageMeta(),
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: `Upcoming events in ${city}`,
            url,
            itemListElement: events.map((event, index) => ({
              "@type": "ListItem",
              position: index + 1,
              item: {
                "@type": "Event",
                name: event.title,
                startDate: event.starts_at,
                endDate: event.ends_at ?? undefined,
                description: event.description ?? undefined,
                image: event.source_image_url ?? undefined,
                url: event.source_url,
                eventStatus: "https://schema.org/EventScheduled",
                eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
                location: {
                  "@type": "Place",
                  name: event.venue_name ?? city,
                  address: [event.address, event.city].filter(Boolean).join(", "),
                },
              },
            })),
          }),
        },
      ],
    };
  },
  component: CityEventsPage,
});

function formatDate(value: string, allDay: boolean) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(allDay ? {} : { hour: "2-digit", minute: "2-digit" }),
    timeZone: "Europe/Nicosia",
  }).format(new Date(value));
}

function CityEventsPage() {
  const { city, events } = Route.useLoaderData();

  if (!city) {
    return (
      <main className="mx-auto min-h-[100dvh] max-w-2xl px-5 py-16">
        <h1 className="text-3xl font-bold">City not found</h1>
        <a className="text-social mt-6 inline-block font-semibold" href="/events/limassol">
          View events in Limassol
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-2xl px-4 py-8 sm:px-6">
      <a href="/" className="text-social text-sm font-semibold">← LiveSocial map</a>
      <header className="mt-6">
        <p className="text-event-orange text-sm font-semibold uppercase tracking-[0.16em]">LiveSocial city guide</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Events in {city}</h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">{CITY_COPY[city]}</p>
      </header>

      <nav aria-label="Cyprus city event guides" className="mt-6 flex flex-wrap gap-2">
        {Object.entries(CITY_BY_SLUG).map(([slug, name]) => (
          <a
            key={slug}
            href={`/events/${slug}`}
            aria-current={name === city ? "page" : undefined}
            className={name === city
              ? "bg-social text-social-foreground rounded-full px-3 py-2 text-sm font-semibold"
              : "glass rounded-full px-3 py-2 text-sm font-semibold"}
          >
            {name}
          </a>
        ))}
      </nav>

      <section className="mt-8" aria-labelledby="upcoming-events">
        <h2 id="upcoming-events" className="text-xl font-semibold">Upcoming events</h2>
        {events.length ? (
          <div className="mt-4 grid gap-3">
            {events.map((event) => (
              <article key={event.id} className="glass overflow-hidden rounded-2xl p-4">
                <p className="text-social text-xs font-semibold">{formatDate(event.starts_at, event.is_all_day)}</p>
                <h3 className="mt-1 text-lg font-semibold leading-snug">
                  <a href={`/x/${event.id}`} className="hover:text-social">{event.title}</a>
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {[event.venue_name, event.address, event.city].filter(Boolean).join(" · ")}
                </p>
                {event.description ? (
                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{event.description}</p>
                ) : null}
                <a
                  href={event.source_url}
                  rel="nofollow external"
                  className="text-social mt-3 inline-block text-sm font-semibold"
                >
                  Official event page →
                </a>
              </article>
            ))}
          </div>
        ) : (
          <div className="glass mt-4 rounded-2xl p-5">
            <p className="font-semibold">No upcoming listings yet.</p>
            <p className="mt-1 text-sm text-muted-foreground">The city guide updates automatically as new public events are published.</p>
          </div>
        )}
      </section>

      <section className="mt-10 rounded-3xl bg-card p-6">
        <h2 className="text-xl font-semibold">Discover real life around you</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Open LiveSocial to explore nearby events, communities and people who are active now.
        </p>
        <a href="/" className="bg-gradient-live mt-4 inline-flex rounded-xl px-4 py-3 text-sm font-semibold text-live-foreground">
          Open the LiveSocial map
        </a>
      </section>
    </main>
  );
}
