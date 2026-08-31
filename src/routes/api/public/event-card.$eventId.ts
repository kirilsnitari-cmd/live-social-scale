/**
 * Branded LiveSocial share card for an event (1200x630 PNG).
 *
 * Public prefix: only ever renders data already exposed by
 * `event_public_card` (public, city-visible, active events). Protected or
 * community-only events fall through to the generic branded card, so nothing
 * private is ever painted into a public image.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { renderOgCard } from "@/lib/og-card.server";


/** Runtimes that cannot rasterise serve the static branded card instead. */
function staticFallback() {
  return new Response(null, {
    status: 302,
    headers: { Location: "/og/livesocial-universal-share-v10.jpg" },
  });
}

const paramsSchema = z.object({ eventId: z.string().uuid() });

export const Route = createFileRoute("/api/public/event-card/$eventId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const parsed = paramsSchema.safeParse(params);
        const headline: [string, string] = ["Присоединяйся", "к событию."];
        const generic = {
          title: "События рядом",
          lines: ["Люди, события и сообщества рядом — прямо сейчас"],
          variant: "event" as const,
          headline,
        };
        if (!parsed.success) {
          const card = await renderOgCard(generic);
          return card ?? staticFallback();
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.rpc("event_public_card", {
          _event_id: parsed.data.eventId,
        });

        const event = data as {
          name: string;
          starts_at: string;
          place: string | null;
          city: string | null;
          going: number;
        } | null;

        const input = event
          ? {
              title: event.name,
              variant: "event" as const,
              headline,
              lines: [
                new Intl.DateTimeFormat("ru-RU", {
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(event.starts_at)),
                [event.place, event.city].filter(Boolean).join(", "),
                `${event.going} идут`,
              ].filter(Boolean),
            }
          : generic;


        const card = await renderOgCard(input);
        return card ?? staticFallback();
      },
    },
  },
});
