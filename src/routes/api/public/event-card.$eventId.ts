/**
 * Branded share card for an event, rendered on demand as SVG.
 *
 * Used as the cover image on the public event page and as the visual
 * preview inside the app, so every shared event looks the same everywhere.
 * Public prefix: only ever renders data already exposed by
 * `event_public_card` (public, active events).
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const paramsSchema = z.object({ eventId: z.string().uuid() });

function escapeXml(value: string) {
  return value.replace(
    /[<>&'"]/g,
    (char) =>
      ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char] ?? char,
  );
}

function clamp(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function card({
  title,
  when,
  where,
  going,
}: {
  title: string;
  when: string;
  where: string;
  going: string;
}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(title)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B0B0F"/>
      <stop offset="100%" stop-color="#14121C"/>
    </linearGradient>
    <linearGradient id="brand" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#FF4FA3"/>
      <stop offset="100%" stop-color="#3FA9FF"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1080" cy="90" r="240" fill="#FF4FA3" opacity="0.16"/>
  <circle cx="120" cy="580" r="220" fill="#3FA9FF" opacity="0.14"/>
  <rect x="0" y="0" width="1200" height="8" fill="url(#brand)"/>
  <g font-family="Inter, system-ui, -apple-system, Segoe UI, sans-serif">
    <text x="80" y="120" fill="#FF4FA3" font-size="26" font-weight="700" letter-spacing="6">LIVE SOCIAL</text>
    <text x="80" y="250" fill="#FFFFFF" font-size="64" font-weight="700">${escapeXml(clamp(title, 30))}</text>
    <text x="80" y="330" fill="#C9C9D6" font-size="34">${escapeXml(clamp(when, 44))}</text>
    <text x="80" y="386" fill="#C9C9D6" font-size="34">${escapeXml(clamp(where, 44))}</text>
    <text x="80" y="470" fill="#3FA9FF" font-size="30" font-weight="600">${escapeXml(going)}</text>
    <rect x="80" y="510" width="330" height="66" rx="24" fill="url(#brand)"/>
    <text x="245" y="553" fill="#0B0B0F" font-size="28" font-weight="700" text-anchor="middle">livesocial.app</text>
  </g>
</svg>`;
}

export const Route = createFileRoute("/api/public/event-card/$eventId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const parsed = paramsSchema.safeParse(params);
        if (!parsed.success) return new Response("Bad request", { status: 400 });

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

        const svg = event
          ? card({
              title: event.name,
              when: new Intl.DateTimeFormat("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                hour: "2-digit",
                minute: "2-digit",
              }).format(new Date(event.starts_at)),
              where: [event.place, event.city].filter(Boolean).join(", ") || "Live Social",
              going: `${event.going} going`,
            })
          : card({
              title: "Live Social",
              when: "Real plans, real people",
              where: "Meet in real life",
              going: "Join on livesocial.app",
            });

        return new Response(svg, {
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        });
      },
    },
  },
});
