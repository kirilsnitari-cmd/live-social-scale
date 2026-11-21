import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { IngestionOptions, IngestionResult } from "./pipeline.server.ts";
import { approvedMoscowSources, snapshotPlan } from "./moscow-snapshot.server.ts";
import { MOSCOW_SCOPE } from "./moscow-scope.server.ts";

type Env = Record<string, string | undefined>;
type Admin = SupabaseClient<Database>;
type Settings = { url: string; key: string };
type Dependencies = {
  now?: () => Date;
  createAdmin?: (settings: Settings) => Promise<Admin>;
  ingest?: (admin: Admin, options: IngestionOptions) => Promise<IngestionResult>;
};
const MAX_BODY_BYTES = 2 * 1024 * 1024;

export function stagingDatabaseSettings(env: Env): Settings {
  const ref = env.MOSCOW_STAGING_PROJECT_REF ?? "";
  const url = new URL(env.MOSCOW_STAGING_SUPABASE_URL ?? "");
  const production = new URL(env.SUPABASE_URL ?? "");
  const key = env.MOSCOW_STAGING_SERVICE_ROLE_KEY ?? "";
  if (!/^[a-z0-9]{20}$/.test(ref) || url.origin !== `https://${ref}.supabase.co`
      || url.pathname !== "/" || url.search || url.hash || url.username || url.password
      || url.hostname === production.hostname || key.length < 20 || key === env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("A separate staging Supabase project and key are required");
  }
  return { url: url.origin, key };
}

function authenticated(request: Request, secret: string | undefined) {
  const bearer = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || secret.length < 32 || Buffer.byteLength(bearer) !== Buffer.byteLength(secret)) return false;
  return timingSafeEqual(Buffer.from(bearer), Buffer.from(secret));
}

async function readSnapshot(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing snapshot");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) throw new Error("Snapshot body limit exceeded");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

async function createStagingAdmin(settings: Settings): Promise<Admin> {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient<Database>(settings.url, settings.key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      // Opaque Supabase secret keys must not be sent as JWT bearer tokens.
      if (settings.key.startsWith("sb_") && headers.get("authorization") === `Bearer ${settings.key}`) headers.delete("authorization");
      headers.set("apikey", settings.key);
      return fetch(input, { ...init, headers, signal: AbortSignal.timeout(15_000) });
    } },
  });
}

/** Separate authenticated staging capability on the existing ingestion route.
 * No request can select the production client. Disabled unless explicitly configured.
 */
export async function handleMoscowStaging(request: Request, env: Env = process.env, deps: Dependencies = {}) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
  if (env.MOSCOW_STAGING_ENABLED !== "true") return reply({ error: "Not found" }, 404);
  if (request.method !== "POST") return reply({ error: "POST required" }, 405);
  if (!authenticated(request, env.MOSCOW_STAGING_INGEST_SECRET)) return reply({ error: "Unauthorized" }, 401);
  const mode = new URL(request.url).searchParams.get("mode") ?? "validate";
  if (!["validate", "review", "map"].includes(mode)) return reply({ error: "Unknown staging mode" }, 400);
  if (mode === "map" && env.MOSCOW_STAGING_MAP_ENABLED !== "true") return reply({ error: "Staging map publication disabled" }, 403);
  let approved: ReturnType<typeof approvedMoscowSources>;
  let settings: Settings | undefined;
  try {
    approved = approvedMoscowSources(env.MOSCOW_STAGING_SOURCES);
    if (mode !== "validate") settings = stagingDatabaseSettings(env);
  } catch {
    return reply({ error: "Moscow staging configuration is unavailable" }, 503);
  }
  const now = (deps.now ?? (() => new Date()))();
  let plan: ReturnType<typeof snapshotPlan>;
  try {
    plan = snapshotPlan(await readSnapshot(request), approved, now);
  } catch {
    return reply({ error: "Invalid, stale, unapproved or oversized Moscow snapshot" }, 400);
  }
  if (mode === "map" && !plan.complete) return reply({ error: "Map mode requires complete, nonempty source snapshots" }, 409);
  if (mode === "validate") return reply({ mode, total: plan.total, complete: plan.complete, databaseWrites: 0 });
  let admin: Admin;
  try {
    admin = await (deps.createAdmin ?? createStagingAdmin)(settings!);
  } catch {
    return reply({ error: "Staging database is unavailable" }, 503);
  }
  const acquired = await admin.rpc("external_ingest_acquire", { _ttl_seconds: 900 });
  if (acquired.error) return reply({ error: "Staging lease is unavailable" }, 503);
  if (!acquired.data) return reply({ skipped: "already-running" }, 409);
  try {
    const ingest = deps.ingest ?? (await import("./pipeline.server")).runIngestion;
    const result = await ingest(admin, {
      adapters: plan.adapters, scope: MOSCOW_SCOPE, window: plan.window, now,
      publish: mode === "map", reconcile: mode === "map" && env.MOSCOW_STAGING_RECONCILE === "true",
    });
    const failed = result.sources.some((s) => s.errors > 0);
    return reply({ mode, target: "staging", result }, failed ? 502 : 200);
  } catch {
    return reply({ error: "Staging ingestion failed; inspect audit before retry" }, 502);
  } finally {
    await admin.rpc("external_ingest_release");
  }
}
