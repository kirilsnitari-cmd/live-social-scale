/**
 * One user-facing error vocabulary.
 *
 * Users must never read a Postgres message, a constraint name, an RLS/policy
 * error or an internal RPC detail. Every mutation failure is classified here
 * into a small set of calm, localized messages; the technical text stays in the
 * console for development only. Nothing is swallowed: every failure still
 * produces a visible message and a logged cause.
 */
import { getLocale, translate } from "@/i18n";

/** Failure classes the product actually needs to talk about. */
export type ErrorClass =
  | "permission"
  | "network"
  | "capacity"
  | "conflict"
  | "state"
  | "notFound"
  | "validation"
  | "unknown";

function rawMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  const candidate = error as { message?: unknown; details?: unknown; hint?: unknown };
  return [candidate.message, candidate.details, candidate.hint]
    .filter((part): part is string => typeof part === "string")
    .join(" ");
}

/** Classifies a backend failure without exposing any of its text. */
export function classifyError(error: unknown): ErrorClass {
  const text = rawMessage(error).toLowerCase();
  const code = String((error as { code?: unknown })?.code ?? "");

  if (!text && !code) return "unknown";

  // Network / transport.
  if (
    text.includes("failed to fetch") ||
    text.includes("networkerror") ||
    text.includes("network request failed") ||
    text.includes("load failed") ||
    text.includes("timeout") ||
    code === "ECONNRESET"
  )
    return "network";

  // Permission and row-level security.
  if (
    code === "42501" ||
    code === "PGRST301" ||
    code === "401" ||
    code === "403" ||
    text.includes("row-level security") ||
    text.includes("row level security") ||
    text.includes("permission denied") ||
    text.includes("not authorized") ||
    text.includes("not authorised") ||
    text.includes("unauthorized") ||
    text.includes("нет доступа") ||
    text.includes("forbidden")
  )
    return "permission";

  // Capacity: raised by the event capacity guard.
  if (text.includes("capacity") || text.includes("мест") || text.includes("full")) return "capacity";

  // Uniqueness / already-exists.
  if (code === "23505" || text.includes("duplicate key") || text.includes("already exists"))
    return "conflict";

  // Invalid state transitions raised deliberately by our own RPCs.
  if (
    text.includes("invalid state") ||
    text.includes("no longer") ||
    text.includes("expired") ||
    text.includes("cancelled") ||
    text.includes("already")
  )
    return "state";

  if (code === "PGRST116" || text.includes("not found")) return "notFound";

  // Constraint / validation shapes.
  if (
    code.startsWith("23") ||
    text.includes("violates") ||
    text.includes("check constraint") ||
    text.includes("invalid input")
  )
    return "validation";

  return "unknown";
}

/**
 * The message a user is allowed to see. `fallback` lets a caller supply the
 * flow-specific copy it already has (event capacity, time validation, …).
 */
export function userMessage(error: unknown, fallback?: string): string {
  // Development-only breadcrumb: the real cause never reaches the UI.
  if (import.meta.env.DEV) console.error("[mutation]", error);
  const locale = getLocale();
  const kind = classifyError(error);
  if (kind === "unknown" && fallback) return fallback;
  return translate(locale, `errors.${kind}`) || fallback || translate(locale, "errors.unknown");
}
