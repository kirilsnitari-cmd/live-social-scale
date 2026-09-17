/**
 * Public community data for shared links (`/c/<slug>`).
 *
 * Runs on the server so crawlers receive real Open Graph metadata in the first
 * HTML response. The read goes through `community_public_page`, which only ever
 * returns open (public) communities, never exposes member identities and only
 * reports how many members are live right now — not where they are.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type PublicCommunityEvent = {
  id: string;
  name: string;
  place: string | null;
  city: string | null;
  starts_at: string;
  ends_at: string | null;
  cover_url?: string | null;
  going: number;
};

export type PublicCommunityCard = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  category: string | null;
  city: string | null;
  cover_url: string | null;
  visibility: string;
  /** visible_in_city | only_by_link — discovery only, never content access. */
  discoverability?: string | null;
  /** open | approval_required | invite_only. */
  join_policy?: string | null;
  /** True for closed/hidden communities: safe facts only, no internal activity. */
  teaser?: boolean;
  member_count: number;
  owner_id: string;
  owner_name: string | null;
  owner_avatar: string | null;
  live_now: number;
  upcoming: PublicCommunityEvent[];
  /** Ready-to-render cover URL (signed when the file lives in private storage). */
  cover_src: string | null;
};

/** Accepts a slug (`limassol-tennis`) or a raw community id. */
export const getPublicCommunity = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ key: z.string().min(1).max(120) }).parse(data))
  .handler(async ({ data }): Promise<PublicCommunityCard | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: card, error } = await supabaseAdmin.rpc("community_public_page", {
      _key: data.key,
    });
    if (error) {
      console.error("[community_public_page]", error.message);
      return null;
    }
    const community = (card as PublicCommunityCard | null) ?? null;
    if (!community) return null;

    let coverSrc: string | null = null;
    if (community.cover_url) {
      if (/^https?:\/\//.test(community.cover_url)) {
        coverSrc = community.cover_url;
      } else {
        const { data: signed } = await supabaseAdmin.storage
          .from("avatars")
          .createSignedUrl(community.cover_url, 60 * 60 * 24 * 7);
        coverSrc = signed?.signedUrl ?? null;
      }
    }

    return {
      ...community,
      upcoming: Array.isArray(community.upcoming) ? community.upcoming : [],
      cover_src: coverSrc,
    };
  });
