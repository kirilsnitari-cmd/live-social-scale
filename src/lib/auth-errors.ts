import type { AuthError } from "@supabase/supabase-js";

import { translate, getLocale } from "@/i18n";

/**
 * Maps a Supabase auth failure onto a localized, human message.
 * Every branch is intentional — users must never see a raw API string.
 */
export function authErrorMessage(error: AuthError | Error | null | undefined): string {
  const locale = getLocale();
  const key = (suffix: string) => translate(locale, `auth.failures.${suffix}`);
  if (!error) return key("unknown");

  const code = (error as AuthError).code ?? "";
  const status = (error as AuthError).status ?? 0;
  const message = error.message?.toLowerCase() ?? "";

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return key("invalidCredentials");
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return key("emailNotConfirmed");
  }
  if (code === "user_already_exists" || message.includes("already registered")) {
    return key("userExists");
  }
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    status === 429
  ) {
    return key("rateLimited");
  }
  if (code === "weak_password" || (message.includes("password") && message.includes("weak"))) {
    return key("weakPassword");
  }
  if (
    code === "unexpected_failure" &&
    (message.includes("send") || message.includes("smtp") || message.includes("mail"))
  ) {
    return key("emailNotSent");
  }
  if (message.includes("error sending") || message.includes("smtp")) {
    return key("emailNotSent");
  }
  if (message.includes("failed to fetch") || message.includes("network")) {
    return key("network");
  }
  return key("unknown");
}
