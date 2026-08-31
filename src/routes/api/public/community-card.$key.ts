/**
 * Branded LiveSocial share card for a community (1200x630 PNG).
 *
 * Reads through `community_public_page`, which only returns safe public facts.
 * Closed/hidden communities arrive as a teaser and get name-level facts only —
 * never their cover or internal activity.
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

const paramsSchema = z.object({ key: z.string().min(1).max(120) });

export const Route = createFileRoute("/api/public/community-card/$key")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const headline: [string, string] = ["Присоединяйся", "к сообществу."];
        const generic = {
          title: "Сообщества рядом",
          lines: ["Люди, события и сообщества рядом — прямо сейчас"],
          variant: "community" as const,
          headline,
        };
        const parsed = paramsSchema.safeParse(params);
        if (!parsed.success) {
          const card = await renderOgCard(generic);
          return card ?? staticFallback();
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.rpc("community_public_page", {
          _key: parsed.data.key,
        });

        const community = data as {
          name: string;
          category: string | null;
          city: string | null;
          member_count: number;
          cover_url: string | null;
          teaser?: boolean;
        } | null;

        let cover: string | null = null;
        if (community && !community.teaser && community.cover_url) {
          if (/^https:\/\//.test(community.cover_url)) {
            cover = community.cover_url;
          } else {
            const { data: signed } = await supabaseAdmin.storage
              .from("avatars")
              .createSignedUrl(community.cover_url, 60 * 60 * 24);
            cover = signed?.signedUrl ?? null;
          }
        }

        const input = community
          ? {
              title: community.name,
              variant: "community" as const,
              headline,
              lines: [
                [community.category, community.city].filter(Boolean).join(" · "),
                `${community.member_count} участников`,
              ].filter(Boolean),
              cover,
            }
          : generic;


        const card = await renderOgCard(input);
        return card ?? staticFallback();
      },
    },
  },
});
