/**
 * Admin controls for the imported-events sync.
 *
 * Two server functions, both admin-only:
 *  - `runExternalSyncNow` triggers the same pipeline the morning schedule runs,
 *    behind the same single-flight database lease, and returns per-source
 *    metrics (fetched / created / updated / skipped / rejected / errors).
 *  - `getExternalSyncStatus` reports the last successful run, the last run's
 *    per-source outcome and the most recent rejected listings.
 *
 * Nothing here returns secrets: the caller sees only source ids, counters and
 * provider-side error text.
 */
import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = { supabase: { from: (table: string) => any }; userId: string };

async function assertAdmin(context: Ctx) {
  const { data, error } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error || !data) throw new Error("forbidden");
}

export type SyncSourceMetrics = {
  source: string;
  status: string;
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  rejected: number;
  errors: number;
  error?: string | null;
};

export const runExternalSyncNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as unknown as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Same lease as the scheduled run: two syncs can never overlap.
    const { data: acquired, error: leaseError } = await supabaseAdmin.rpc(
      "external_ingest_acquire",
      { _ttl_seconds: 900 },
    );
    if (leaseError) throw new Error("Sync unavailable");
    if (!acquired) return { running: true as const };

    try {
      const { runIngestion } = await import("@/lib/ingest/pipeline.server");
      const result = await runIngestion(supabaseAdmin);
      return {
        running: false as const,
        startedAt: result.startedAt,
        finishedAt: result.finishedAt,
        retired: result.retired,
        sourcesChecked: result.sources.length,
        sources: result.sources.map(
          (report): SyncSourceMetrics => ({
            source: report.source,
            status: report.status,
            fetched: report.fetched,
            created: report.inserted,
            updated: report.updated,
            skipped: report.skipped,
            rejected: report.rejected,
            errors: report.errors,
            error: report.error ?? null,
          }),
        ),
      };
    } finally {
      await supabaseAdmin.rpc("external_ingest_release");
    }
  });

export const getExternalSyncStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as unknown as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [{ data: runs }, { data: rejections }, published] = await Promise.all([
      supabaseAdmin
        .from("external_ingestion_runs")
        .select(
          "source, status, started_at, finished_at, fetched_count, inserted_count, updated_count, skipped_count, published_count, error_count, error_summary",
        )
        .order("started_at", { ascending: false })
        .limit(40),
      supabaseAdmin
        .from("external_event_rejections")
        .select("source, title, reason, detail, created_at")
        .order("created_at", { ascending: false })
        .limit(15),
      supabaseAdmin
        .from("external_events")
        .select("id", { count: "exact", head: true })
        .eq("is_published", true)
        .eq("status", "active"),
    ]);

    const all = runs ?? [];
    const lastRunAt = all[0]?.started_at ?? null;
    const lastRun = all.filter((row) => row.started_at === lastRunAt);
    const lastSuccessAt =
      all.find((row) => row.status === "ok" && row.finished_at)?.finished_at ?? null;

    // Per-source coverage: latest attempt, latest success and the latest counters.
    const sources = [...new Set(all.map((row) => row.source))].map((source) => {
      const rows = all.filter((row) => row.source === source);
      const latest = rows[0];
      const success = rows.find((row) => row.status === "ok" && row.finished_at);
      return {
        source,
        lastAttemptAt: latest?.started_at ?? null,
        lastSuccessAt: success?.finished_at ?? null,
        runStatus: latest?.status ?? null,
        fetched: latest?.fetched_count ?? 0,
        created: latest?.inserted_count ?? 0,
        updated: latest?.updated_count ?? 0,
        rejected: latest?.skipped_count ?? 0,
        published: latest?.published_count ?? 0,
        errors: latest?.error_count ?? 0,
        error: latest?.error_summary ?? null,
      };
    });

    return {
      lastRunAt,
      lastSuccessAt,
      publishedActive: published.count ?? null,
      sources,
      lastRun: lastRun.map((row) => ({
        source: row.source,
        status: row.status,
        fetched: row.fetched_count,
        created: row.inserted_count,
        updated: row.updated_count,
        skipped: row.skipped_count,
        published: row.published_count,
        errors: row.error_count,
        error: row.error_summary,
      })),
      rejections: rejections ?? [],
    };
  });
