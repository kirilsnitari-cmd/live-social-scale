/**
 * Public community data for shared links.
 *
 * Runs on the server so crawlers receive real Open Graph metadata in the first
 * HTML response. The read goes through `community_public_card`, which only ever
 * returns open (public) communities and never exposes member identities.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type PublicCommunityCard = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  city: string | null;
  visibility: string;
  member_count: number;
  owner_name: string | null;
};

export const getPublicCommunity = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ communityId: z.string().uuid() }).parse(data))
  .handler(async ({ data }): Promise<PublicCommunityCard | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: card, error } = await supabaseAdmin.rpc("community_public_card", {
      _community_id: data.communityId,
    });
    if (error) {
      console.error("[community_public_card]", error.message);
      return null;
    }
    return (card as PublicCommunityCard | null) ?? null;
  });
