/**
 * Admin/debug panel for the imported public events sync.
 *
 * Admin-only by role AND by server function: the button calls the same pipeline
 * the morning schedule uses, so a manual test can never diverge from production
 * behaviour. Nothing sensitive is displayed — source ids, counters and the
 * provider's own error text only.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { RowGroup, Section } from "@/components/ui/section";
import { useAuth } from "@/hooks/useAuth";
import { getLocale } from "@/i18n";
import { userMessage } from "@/lib/errors";
import { getExternalSyncStatus, runExternalSyncNow } from "@/lib/external-sync.functions";
import {
  SOURCE_COVERAGE,
  type SourceCoverage,
  type SourceCoverageStatus,
} from "@/lib/ingest/source-catalog";

function when(value: string | null | undefined, locale: string): string {
  if (!value) return locale === "ru" ? "нет данных" : "no data";
  return new Date(value).toLocaleString(locale === "ru" ? "ru-RU" : "en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const STATUS_LABEL: Record<SourceCoverageStatus, { ru: string; en: string }> = {
  active: { ru: "активен", en: "active" },
  incomplete: { ru: "неполный", en: "incomplete" },
  blocked: { ru: "заблокирован", en: "blocked" },
  missing_api_key: { ru: "нет ключа API", en: "missing API key" },
};

const STATUS_STYLE: Record<SourceCoverageStatus, string> = {
  active: "bg-primary/15 text-primary",
  incomplete: "bg-muted text-muted-foreground",
  blocked: "bg-destructive/15 text-destructive",
  missing_api_key: "bg-destructive/15 text-destructive",
};

/** Declared capability, corrected by what the last run actually reported. */
function effectiveStatus(
  row: SourceCoverage,
  error: string | null,
  runStatus: string | null,
): SourceCoverageStatus {
  if (error && /api[_ ]?key/i.test(error)) return "missing_api_key";
  if (error && /\b403\b|forbidden/i.test(error)) return "blocked";
  if (row.status !== "active") return row.status;
  if (error || runStatus === "error") return "incomplete";
  return "active";
}

export function EventSyncSection() {
  const { isAdmin } = useAuth();
  const locale = getLocale();
  const ru = locale === "ru";
  const queryClient = useQueryClient();
  const fetchStatus = useServerFn(getExternalSyncStatus);
  const runSync = useServerFn(runExternalSyncNow);
  const [lastRun, setLastRun] = useState<Awaited<ReturnType<typeof runSync>> | null>(null);

  const status = useQuery({
    queryKey: ["external-sync-status"],
    enabled: isAdmin,
    queryFn: () => fetchStatus({}),
  });

  const sync = useMutation({
    mutationFn: () => runSync({}),
    onSuccess: (result) => {
      setLastRun(result);
      if (result.running) {
        toast.info(ru ? "Синхронизация уже выполняется" : "A sync is already running");
        return;
      }
      toast.success(ru ? "Синхронизация завершена" : "Sync finished");
      void queryClient.invalidateQueries({ queryKey: ["external-sync-status"] });
      void queryClient.invalidateQueries({ queryKey: ["external-events"] });
    },
    onError: (error) => toast.error(userMessage(error)),
  });

  if (!isAdmin) return null;

  const totals =
    lastRun && !lastRun.running
      ? lastRun.sources.reduce(
          (acc, row) => ({
            fetched: acc.fetched + row.fetched,
            created: acc.created + row.created,
            updated: acc.updated + row.updated,
            skipped: acc.skipped + row.skipped,
            rejected: acc.rejected + row.rejected,
            errors: acc.errors + row.errors,
          }),
          { fetched: 0, created: 0, updated: 0, skipped: 0, rejected: 0, errors: 0 },
        )
      : null;

  return (
    <Section title={ru ? "Импорт событий (админ)" : "Event import (admin)"}>
      <RowGroup className="p-4">
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>
            {ru ? "Последний запуск: " : "Last run: "}
            {when(status.data?.lastRunAt, locale)}
          </p>
          <p>
            {ru ? "Последняя успешная синхронизация: " : "Last successful sync: "}
            {when(status.data?.lastSuccessAt, locale)}
          </p>
          <p>
            {ru ? "Активных импортированных событий: " : "Active imported events: "}
            {status.data?.publishedActive ?? "—"}
          </p>
          <p>{ru ? "Расписание: каждое утро 06:00" : "Schedule: every morning at 06:00"}</p>
        </div>

        <Button
          className="mt-4 w-full"
          variant="secondary"
          disabled={sync.isPending}
          onClick={() => sync.mutate()}
        >
          <RefreshCw className={sync.isPending ? "mr-2 size-4 animate-spin" : "mr-2 size-4"} />
          {ru ? "Синхронизировать сейчас" : "Run event sync now"}
        </Button>

        {totals ? (
          <div className="mt-4 space-y-2 text-xs">
            <p className="font-medium">
              {ru ? "Источников проверено: " : "Sources checked: "}
              {lastRun && !lastRun.running ? lastRun.sourcesChecked : 0} · {ru ? "получено" : "fetched"}{" "}
              {totals.fetched} · {ru ? "создано" : "created"} {totals.created} ·{" "}
              {ru ? "обновлено" : "updated"} {totals.updated} · {ru ? "пропущено" : "skipped"}{" "}
              {totals.skipped} · {ru ? "отклонено" : "rejected"} {totals.rejected} ·{" "}
              {ru ? "ошибок" : "errors"} {totals.errors}
            </p>
            <ul className="space-y-1 text-muted-foreground">
              {(lastRun && !lastRun.running ? lastRun.sources : []).map((row) => (
                <li key={row.source} className="break-words">
                  <span className="text-foreground">{row.source}</span> — {row.status} ·{" "}
                  {row.fetched}/{row.created}/{row.updated}/{row.skipped}/{row.rejected}
                  {row.error ? <span className="text-destructive"> · {row.error}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-5 space-y-2 text-xs">
          <p className="font-medium">{ru ? "Покрытие источников" : "Source coverage"}</p>
          <ul className="space-y-2">
            {SOURCE_COVERAGE.map((row) => {
              const run = status.data?.sources?.find((item) => item.source === row.source);
              const effective = effectiveStatus(row, run?.error ?? null, run?.runStatus ?? null);
              return (
                <li key={row.source} className="rounded-xl border border-border/60 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{row.label}</p>
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block truncate text-muted-foreground underline"
                      >
                        {row.url}
                      </a>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 ${STATUS_STYLE[effective]}`}>
                      {STATUS_LABEL[effective][ru ? "ru" : "en"]}
                    </span>
                  </div>
                  <p className="mt-2 text-muted-foreground">
                    {ru ? "Попытка: " : "Attempt: "}
                    {when(run?.lastAttemptAt, locale)} · {ru ? "успех: " : "success: "}
                    {when(run?.lastSuccessAt, locale)}
                  </p>
                  <p className="text-muted-foreground">
                    {ru ? "получено" : "fetched"} {run?.fetched ?? 0} · {ru ? "создано" : "created"}{" "}
                    {run?.created ?? 0} · {ru ? "обновлено" : "updated"} {run?.updated ?? 0} ·{" "}
                    {ru ? "отклонено" : "rejected"} {run?.rejected ?? 0}
                  </p>
                  {run?.error ? (
                    <p className="mt-1 break-words text-destructive">{run.error}</p>
                  ) : null}
                  <p className="mt-1 break-words text-muted-foreground">
                    {ru ? "Дальше: " : "Next: "}
                    {ru ? row.nextActionRu : row.nextActionEn}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>


        {status.data?.rejections?.length ? (
          <div className="mt-4 space-y-1 text-xs">
            <p className="font-medium">{ru ? "Последние отклонённые" : "Recent rejected"}</p>
            <ul className="space-y-1 text-muted-foreground">
              {status.data.rejections.map((row, index) => (
                <li key={`${row.source}-${index}`} className="break-words">
                  <span className="text-foreground">{row.reason}</span> · {row.source} ·{" "}
                  {row.title ?? "—"}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </RowGroup>
    </Section>
  );
}
