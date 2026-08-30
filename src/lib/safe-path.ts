/**
 * Same-origin path guard for post-auth deep links.
 *
 * A shared invite/event/community link must survive sign-in, Google OAuth and
 * onboarding, so the intended path is carried as a search param. Only a plain
 * same-origin path is ever accepted: "//evil.com" and "/\\evil.com" are
 * protocol-relative URLs that browsers treat as another origin, so they are
 * rejected in favour of the home screen.
 */
export function safePath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}
