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

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Single-flight: the database lease is the only arbiter, so a scheduled wake
  // and a manual trigger can never run two concurrent imports. A crashed run
  // recovers on its own because the lease expires (15 minutes).
  const { data: acquired, error: leaseError } = await supabaseAdmin.rpc("external_ingest_acquire", {
    _ttl_seconds: 900,
  });
  if (leaseError) {
    console.error("[ingest] lease error", leaseError.message);
    return Response.json({ error: "Ingestion unavailable" }, { status: 500 });
  }
  if (!acquired) {
    return Response.json(
      { skipped: "already-running" },
      { status: 409, headers: { "cache-control": "no-store" } },
    );
  }

  try {
    const { runIngestion } = await import("@/lib/ingest/pipeline.server");
    const result = await runIngestion(supabaseAdmin);
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("[ingest] run failed", error);
    return Response.json({ error: "Ingestion failed" }, { status: 500 });
  } finally {
    await supabaseAdmin.rpc("external_ingest_release");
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
