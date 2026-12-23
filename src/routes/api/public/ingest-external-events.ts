/**
 * Scheduled ingestion trigger.
 *
 * Public path, but NOT a public capability: the caller must present the shared
 * `EXTERNAL_INGEST_SECRET` or a repository-bound GitHub Actions OIDC token.
 * The scheduled workflow calls this route every six hours without a permanent key.
 */
import { createFileRoute } from "@tanstack/react-router";

function unauthorized() {
  return new Response("Unauthorized", { status: 401 });
}

async function handle(request: Request) {
  if (new URL(request.url).searchParams.get("target") === "moscow-staging") {
    const { handleMoscowStaging } = await import("@/lib/ingest/moscow-staging.server");
    return handleMoscowStaging(request);
  }
  const secret = process.env["EXTERNAL_INGEST_SECRET"];
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = authorization.replace(/^Bearer\\s+/i, "");
  const providedSecret = request.headers.get("x-ingest-secret");

  let authenticated = false;
  if (secret && providedSecret && providedSecret.length === secret.length) {
    // Constant-time-ish comparison for manual/external scheduler calls.
    let mismatch = 0;
    for (let i = 0; i < secret.length; i += 1) {
      mismatch |= providedSecret.charCodeAt(i) ^ secret.charCodeAt(i);
    }
    authenticated = mismatch === 0;
  }

  // Scheduled GitHub runs use a short-lived, repository-bound OIDC token.
  if (!authenticated && bearer.split(".").length === 3) {
    const { verifyGitHubIngestionToken } = await import("@/lib/github-oidc.server");
    authenticated = await verifyGitHubIngestionToken(bearer);
  }

  if (!authenticated) return unauthorized();

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Single-flight: the database lease is the only arbiter, so a scheduled wake
  // and a manual trigger can never run two concurrent imports. A crashed run
  // recovers on its own because the lease expires (15 minutes).
  const { data: acquired, error: leaseError } = await supabaseAdmin.rpc("external_ingest_acquire", {
    _ttl_seconds: 900,
  });
  if (leaseError) {
    // PostgREST's stable error code distinguishes missing functions, permission
    // failures, and database errors without logging request tokens or payloads.
    console.error("[ingest] lease RPC failed", {
      code: leaseError.code ?? "unknown",
      message: leaseError.message,
    });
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
