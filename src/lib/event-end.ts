/** Shared event end rule for client visibility and server expiry. */
export const EVENT_FALLBACK_DURATION_MS = 2 * 60 * 60 * 1000;
export function eventEndsAtMs(event: { starts_at: string; ends_at?: string | null }): number {
  const end = event.ends_at ? new Date(event.ends_at).getTime() : NaN;
  if (Number.isFinite(end)) return end;
  const start = new Date(event.starts_at).getTime();
  return Number.isFinite(start) ? start + EVENT_FALLBACK_DURATION_MS : NaN;
}
