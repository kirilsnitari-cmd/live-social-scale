/**
 * Public event data for shared links.
 *
 * Runs on the server so crawlers (Telegram, WhatsApp, X, LinkedIn, iMessage)
 * receive real Open Graph metadata in the first HTML response. The read goes
 * through `event_public_card`, which only ever returns active *public* events
 * and never exposes attendee identities.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type PublicEventCard = {
  id: string;
  name: string;
  description: string | null;
  place: string | null;
  city: string | null;
  starts_at: string;
  capacity: number | null;
  status: string;
  visibility: string;
  going: number;
  host_name: string | null;
};

export const getPublicEvent = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ eventId: z.string().uuid() }).parse(data))
  .handler(async ({ data }): Promise<PublicEventCard | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: card, error } = await supabaseAdmin.rpc("event_public_card", {
      _event_id: data.eventId,
    });
    if (error) {
      console.error("[event_public_card]", error.message);
      return null;
    }
    return (card as PublicEventCard | null) ?? null;
  });
