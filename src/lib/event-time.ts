/**
 * One implementation of event date/time rules for every editor:
 * Create Event, Manage/Edit Event and community event creation.
 *
 * `datetime-local` gives "YYYY-MM-DDTHH:mm" without a zone, so we parse the
 * parts explicitly instead of letting the browser guess. A value therefore
 * always means "this wall-clock time here" and is stored as the matching UTC
 * instant — editing never shifts a saved event by a timezone offset.
 *
 * The database keeps its `events_ends_after_start` constraint; this module only
 * makes sure an invalid pair is never submitted in the first place.
 */

/** Product default when a duration cannot be preserved. */
export const DEFAULT_EVENT_DURATION_MS = 2 * 60 * 60 * 1000;
/** Never allow a zero-length event. */
export const MIN_EVENT_DURATION_MS = 60 * 60 * 1000;

export function parseLocalDateTime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Date → the "YYYY-MM-DDTHH:mm" shape a `datetime-local` input expects. */
export function toLocalInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local wall-clock input → the UTC instant to store, or null when unparseable. */
export function localInputToISO(value: string): string | null {
  return parseLocalDateTime(value)?.toISOString() ?? null;
}

/**
 * Keeps End valid whenever Start moves. The previous duration is preserved when
 * it is known and sane; otherwise End becomes start + product default. End is
 * never left behind on the previous day.
 */
export function endForNewStart(
  previousStart: string,
  previousEnd: string,
  nextStart: string,
): string {
  const start = parseLocalDateTime(nextStart);
  if (!start) return previousEnd;

  const oldStart = parseLocalDateTime(previousStart);
  const oldEnd = parseLocalDateTime(previousEnd);
  const duration =
    oldStart && oldEnd && oldEnd.getTime() > oldStart.getTime()
      ? oldEnd.getTime() - oldStart.getTime()
      : null;

  if (oldEnd && !duration) {
    // A previously invalid pair still needs a valid result.
    return toLocalInput(new Date(start.getTime() + DEFAULT_EVENT_DURATION_MS));
  }
  if (!oldEnd) {
    return previousEnd
      ? previousEnd
      : toLocalInput(new Date(start.getTime() + DEFAULT_EVENT_DURATION_MS));
  }
  if (oldEnd.getTime() > start.getTime() && duration) {
    // Still valid — respect what the host chose.
    return previousEnd;
  }
  return toLocalInput(new Date(start.getTime() + Math.max(duration ?? 0, MIN_EVENT_DURATION_MS)));
}

export type EventTimeIssue = "startInvalid" | "endInvalid" | "endBeforeStart" | "endMissing" | null;

/** The single source of truth for whether a start/end pair may be submitted. */
export function validateEventTimes(startValue: string, endValue: string): EventTimeIssue {
  const start = parseLocalDateTime(startValue);
  if (!start) return "startInvalid";
  if (!endValue.trim()) return "endMissing";
  const end = parseLocalDateTime(endValue);
  if (!end) return "endInvalid";
  if (end.getTime() <= start.getTime()) return "endBeforeStart";
  return null;
}

/**
 * Turns a database rejection into something a person can act on. The technical
 * message stays in the console for developers.
 *
 * A community authorization rejection (RLS / `can_manage_community` trigger) is
 * a *known* outcome, not an unknown failure, so it never falls back to the
 * generic "try again" copy.
 */
export function friendlyEventError(
  message: string,
  fallback: string,
  timeMessage: string,
  permissionMessage?: string,
) {
  // Technical details stay out of production output.
  if (import.meta.env.DEV) console.error("[event mutation]", message);
  if (
    permissionMessage &&
    /row-level security|violates row|42501|can_manage_community|not authori[sz]ed|permission denied|only.*(owner|host|admin)/i.test(
      message,
    )
  )
    return permissionMessage;
  if (/events_ends_after_start|check constraint|violates/i.test(message)) return timeMessage;
  return fallback;
}
