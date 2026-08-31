/**
 * Branded LiveSocial share card for a live intention (1200x630 PNG).
 *
 * Privacy first: only the activity category of an *active* live status is ever
 * painted. No name, no avatar, no note, no coordinates — not even approximate
 * ones. Expired, inactive or unknown ids fall through to the generic Live card.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { categoryLabel } from "@/config/liveActivities";
import { renderOgCard } from "@/lib/og-card.server";

/** Runtimes that cannot rasterise serve the static branded card instead. */
function staticFallback() {
  return new Response(null, {
    status: 302,
    headers: { Location: "/og/livesocial-universal-share-v10.jpg" },
  });
}

const paramsSchema = z.object({ liveId: z.string().uuid() });

export const Route = createFileRoute("/api/public/live-card/$liveId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const headline: [string, string] = ["Прямо сейчас", "рядом с вами."];
        const generic = {
          title: "Живое намерение",
          lines: ["Реальные люди. Реальное место. Реальное время."],
          variant: "live" as const,
          headline,
          badge: "LIVE NOW",
        };

        const parsed = paramsSchema.safeParse(params);
        if (!parsed.success) {
          const card = await renderOgCard(generic);
          return card ?? staticFallback();
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin
          .from("live_statuses")
          .select("category,is_active,expires_at")
          .eq("id", parsed.data.liveId)
          .maybeSingle();

        const isLive =
          !!data && data.is_active && new Date(data.expires_at).getTime() > Date.now();
        const activity = isLive ? categoryLabel(data.category) : null;

        const card = await renderOgCard(
          activity ? { ...generic, title: activity } : generic,
        );
        return card ?? staticFallback();
      },
    },
  },
});
