/**
 * Scheduled ingestion trigger.
 *
 * Public path, but NOT a public capability: the caller must present the shared
 * `EXTERNAL_INGEST_SECRET`. Intended to be called every 6 hours by a scheduler
 * (pg_cron / external cron) against the stable project URL.
 */
import { createFileRoute } from "@tanstack/react-router";

function unauthorized() {
  return new Response("Unauthorized", { status: 401 });
}

async function handle(request: Request) {
  const secret = process.env["EXTERNAL_INGEST_SECRET"];
  if (!secret) return new Response("Ingestion is not configured", { status: 503 });

  const provided =
    request.headers.get("x-ingest-secret") ??
    (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  // Constant-time-ish comparison; lengths are fixed by configuration.
  if (!provided || provided.length !== secret.length) return unauthorized();
  let mismatch = 0;
  for (let i = 0; i < secret.length; i += 1) mismatch |= provided.charCodeAt(i) ^ secret.charCodeAt(i);
  if (mismatch !== 0) return unauthorized();

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { runIngestion } = await import("@/lib/ingest/pipeline.server");
    const result = await runIngestion(supabaseAdmin);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[ingest] run failed", error);
    return Response.json({ error: "Ingestion failed" }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/public/ingest-external-events")({
  server: {
    handlers: {
      POST: ({ request }) => handle(request),
      GET: ({ request }) => handle(request),
    },
  },
});
