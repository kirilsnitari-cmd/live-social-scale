/**
 * Public page for an imported external event.
 *
 * Deliberately separate from `/event/$eventId`: an imported listing is not a
 * LiveSocial event, so it gets its own URL space (`/x/...`), its own metadata
 * and no host/RSVP surface. `noindex` keeps us from competing with the official
 * organiser page in search results.
 */
import { createFileRoute } from "@tanstack/react-router";

import { ExternalEventDetails } from "@/components/social/ExternalEventDetails";
import { Button } from "@/components/ui/button";
import { toExternalEvent } from "@/lib/external-events";
import { getPublicExternalEvent } from "@/lib/external-events.functions";
import { PUBLIC_SITE_URL, universalOgImageMeta } from "@/lib/share";
import { translate, getLocale } from "@/i18n";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/x/$externalId")({
  validateSearch: (search: Record<string, unknown>): { company?: "create" } =>
    search.company === "create" ? { company: "create" } : {},
  loader: async ({ params }) => {
    if (!UUID.test(params.externalId)) return { row: null };
    const row = await getPublicExternalEvent({
      data: { id: params.externalId },
    });
    return { row };
  },
  head: ({ params, loaderData }) => {
    const url = `${PUBLIC_SITE_URL}/x/${params.externalId}`;
    const row = loaderData?.row ?? null;
    const title = row ? `${row.title} — LiveSocial` : translate(getLocale(), "external.metaTitle");
    const description = row
      ? [row.venue_name, row.city, translate(getLocale(), "external.badge")]
          .filter(Boolean)
          .join(" · ")
          .slice(0, 158)
      : translate(getLocale(), "external.metaDescription");
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: "noindex, follow" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        ...universalOgImageMeta(),
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  errorComponent: () => <Missing />,
  notFoundComponent: () => <Missing />,
  component: ExternalEventRoute,
});

function Missing() {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-lg font-semibold">{translate(getLocale(), "external.missingTitle")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {translate(getLocale(), "external.missingBody")}
      </p>
      <Button asChild className="mt-6">
        <a href="/">{translate(getLocale(), "external.backToMap")}</a>
      </Button>
    </main>
  );
}

function ExternalEventRoute() {
  const { row } = Route.useLoaderData();
  if (!row) return <Missing />;
  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-md overflow-x-hidden px-4 py-6">
      <ExternalEventDetails event={toExternalEvent(row)} />
    </main>
  );
}
