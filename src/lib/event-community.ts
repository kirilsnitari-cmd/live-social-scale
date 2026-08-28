/**
 * Community attribution for events — "Hosted by <community>".
 *
 * An event created inside a community keeps its `community_id` forever, so
 * every surface that shows the event can show where it belongs and link to
 * `/c/<slug>`. The community cover doubles as the event's image fallback, so
 * a community event never renders a bare placeholder.
 */
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatars } from "@/lib/avatar";

export type EventCommunity = {
  id: string;
  name: string;
  /** Canonical link target; falls back to the id when a slug is missing. */
  slug: string;
  /** Signed, renderable cover URL when the community has one. */
  cover_src: string | null;
};

/**
 * Loads the communities behind a set of events in one round trip.
 * Communities the viewer may not read are simply absent from the map.
 */
export async function fetchEventCommunities(
  communityIds: (string | null | undefined)[],
): Promise<Map<string, EventCommunity>> {
  const ids = [...new Set(communityIds.filter(Boolean) as string[])];
  const result = new Map<string, EventCommunity>();
  if (!ids.length) return result;

  const { data } = await supabase
    .from("communities")
    .select("id, name, slug, cover_url")
    .in("id", ids);
  const rows = data ?? [];
  const covers = await resolveAvatars(rows.map((row) => row.cover_url));

  for (const row of rows) {
    result.set(row.id, {
      id: row.id,
      name: row.name,
      slug: row.slug ?? row.id,
      cover_src: (row.cover_url ? covers.get(row.cover_url) : null) ?? null,
    });
  }
  return result;
}

/** Event cover first, community cover second — the shared fallback order. */
export function eventCoverSrc(
  cover: string | null | undefined,
  community: EventCommunity | null | undefined,
): string | null {
  return cover ?? community?.cover_src ?? null;
}
