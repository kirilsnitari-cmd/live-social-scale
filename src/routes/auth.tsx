import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MailCheck, Radio, Sparkles, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { BrandMark } from "@/components/brand/BrandMark";
import { LanguageSwitcher } from "@/components/settings/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession, useSignOut } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { authErrorMessage } from "@/lib/auth-errors";

const searchSchema = z.object({
  redirect: z.string().optional(),
  mode: z.enum(["signin", "signup", "forgot"]).optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Sign in to Live Social" },
      {
        name: "description",
        content:
          "Sign in to Live Social to share live intentions, join communities and discover what is happening around you.",
      },
      { property: "og:title", content: "Sign in to Live Social" },
      {
        property: "og:description",
        content: "Live intentions instead of followers. Join Live Social.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

type AccountType = "user" | "business";
type Screen = "form" | "confirm" | "forgot";

const RESEND_COOLDOWN = 45;

function AuthPage() {
  const navigate = useNavigate();
  const { redirect, mode } = Route.useSearch();
  const { session, loading } = useSession();
  const signOutFully = useSignOut();
  const { t } = useI18n();

  const [screen, setScreen] = useState<Screen>(mode === "forgot" ? "forgot" : "form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("user");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const safeRedirect = redirect && redirect.startsWith("/") ? redirect : "/";
  // Preserve the intended destination across provider round-trips (email links,
  // Google OAuth) — otherwise flows like the MCP consent screen land on "/".
  const returnUrl = typeof window !== "undefined" ? `${window.location.origin}${safeRedirect}` : "";

  useEffect(() => {
    if (!loading && session) navigate({ to: safeRedirect });
  }, [loading, session, navigate, safeRedirect]);

  // Resend throttle — prevents users from tripping the provider rate limit.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function validEmail(value: string) {
    return z.string().email().safeParse(value.trim()).success;
  }

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!validEmail(email)) return setError(t("auth.validation.emailRequired"));
    setBusy(true);
    const { error: failure } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (failure) {
      // An unconfirmed account gets the resend screen instead of a dead end.
      if (failure.code === "email_not_confirmed") {
        setScreen("confirm");
        setNotice(null);
      }
      return setError(authErrorMessage(failure));
    }
    navigate({ to: safeRedirect });
  }

  async function handleSignUp(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!displayName.trim()) return setError(t("auth.validation.nameRequired"));
    if (!validEmail(email)) return setError(t("auth.validation.emailRequired"));
    if (password.length < 8) return setError(t("auth.validation.passwordShort"));
    if (password !== confirmPassword) return setError(t("auth.validation.passwordMismatch"));

    setBusy(true);
    const { data, error: failure } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: returnUrl,
        data: { display_name: displayName.trim(), account_type: accountType },
      },
    });
    setBusy(false);
    if (failure) return setError(authErrorMessage(failure));

    // With email confirmation on, signUp returns no session: the user is NOT
    // signed in until the link is opened. Never treat this as a success login.
    if (data.session) {
      navigate({ to: safeRedirect });
      return;
    }
    setScreen("confirm");
    setCooldown(RESEND_COOLDOWN);
  }

  async function handleResend() {
    setError(null);
    setNotice(null);
    if (!validEmail(email)) return setError(t("auth.validation.emailRequired"));
    setBusy(true);
    const { error: failure } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: returnUrl },
    });
    setBusy(false);
    if (failure) return setError(authErrorMessage(failure));
    setCooldown(RESEND_COOLDOWN);
    setNotice(t("auth.resendSent", { email: email.trim() }));
  }

  async function handleForgot(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!validEmail(email)) return setError(t("auth.validation.emailRequired"));
    setBusy(true);
    const { error: failure } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (failure) return setError(authErrorMessage(failure));
    // Neutral wording: never reveal whether the address has an account.
    setNotice(t("auth.resetLinkSent", { email: email.trim() }));
  }

  async function handleGoogle(switchAccount = false) {
    setError(null);
    setBusy(true);
    // An explicit tap must never silently reuse the last Google account.
    if (switchAccount) await signOutFully();
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: returnUrl,
      extraParams: { prompt: "select_account" },
    });
    setBusy(false);
    if (result.error) {
      toast.error(t("auth.failures.googleFailed"));
      return;
    }
    if (result.redirected) return;
    navigate({ to: safeRedirect });
  }

  const feedback = (
    <>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-xs text-social">{notice}</p> : null}
    </>
  );

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col justify-between px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8">
      <header className="pt-6">
        <div className="flex items-start justify-between">
          <BrandMark className="size-16" glow alt="" />
          <LanguageSwitcher />
        </div>
        <span className="glass mt-5 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 text-live" aria-hidden />
          {t("common.tagline")}
        </span>
        <h1 className="mt-4 text-4xl leading-tight font-bold">
          <span className="text-gradient-live">Live</span> Social
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">{t("auth.heroSubtitle")}</p>
        <div className="mt-5 flex gap-2 text-xs text-muted-foreground">
          <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5">
            <Radio className="size-3.5 text-live" aria-hidden /> {t("auth.chipLive")}
          </span>
          <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5">
            <Users className="size-3.5 text-social" aria-hidden /> {t("auth.chipCommunities")}
          </span>
        </div>
      </header>

      <div className="glass mt-8 rounded-3xl p-5">
        {screen === "confirm" ? (
          <div className="space-y-4 text-center">
            <MailCheck className="mx-auto size-10 text-live" aria-hidden />
            <h2 className="text-lg font-semibold">{t("auth.checkEmailTitle")}</h2>
            <p className="text-sm text-muted-foreground">
              {t("auth.checkEmailBody", { email: email.trim() })}
            </p>
            {feedback}
            <Button
              variant="live"
              className="w-full"
              disabled={busy || cooldown > 0}
              onClick={handleResend}
            >
              {cooldown > 0
                ? t("auth.resendCooldown", { seconds: cooldown })
                : t("auth.resendEmail")}
            </Button>
            <Button
              variant="ghost"
              className="w-full text-xs text-muted-foreground"
              onClick={() => {
                setScreen("form");
                setError(null);
                setNotice(null);
              }}
            >
              {t("auth.backToSignIn")}
            </Button>
          </div>
        ) : screen === "forgot" ? (
          <form className="space-y-4" onSubmit={handleForgot}>
            <h2 className="text-lg font-semibold">{t("auth.forgotTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("auth.forgotBody")}</p>
            <div className="space-y-2">
              <Label htmlFor="email-forgot">{t("auth.email")}</Label>
              <Input
                id="email-forgot"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            {feedback}
            <Button type="submit" variant="live" className="w-full" disabled={busy}>
              {t("auth.sendResetLink")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full text-xs text-muted-foreground"
              onClick={() => {
                setScreen("form");
                setError(null);
                setNotice(null);
              }}
            >
              {t("auth.backToSignIn")}
            </Button>
          </form>
        ) : (
          <>
            <Tabs
              defaultValue={mode === "signup" ? "signup" : "signin"}
              onValueChange={() => {
                setError(null);
                setNotice(null);
              }}
            >
              <TabsList className="grid w-full grid-cols-2 rounded-2xl">
                <TabsTrigger value="signin" className="rounded-xl">
                  {t("auth.tabSignIn")}
                </TabsTrigger>
                <TabsTrigger value="signup" className="rounded-xl">
                  {t("auth.tabSignUp")}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="signin">
                <form className="mt-5 space-y-4" onSubmit={handleSignIn}>
                  <div className="space-y-2">
                    <Label htmlFor="email">{t("auth.email")}</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">{t("auth.password")}</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                  {feedback}
                  <Button type="submit" variant="live" className="w-full" disabled={busy}>
                    {t("auth.signIn")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full text-xs text-muted-foreground"
                    onClick={() => {
                      setScreen("forgot");
                      setError(null);
                      setNotice(null);
                    }}
                  >
                    {t("auth.forgotPassword")}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form className="mt-5 space-y-4" onSubmit={handleSignUp}>
                  <div className="space-y-2">
                    <Label htmlFor="name">{t("auth.displayName")}</Label>
                    <Input
                      id="name"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={t("auth.displayNamePlaceholder")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("auth.accountType")}</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { value: "user", label: t("auth.accountPerson") },
                          { value: "business", label: t("auth.accountBusiness") },
                        ] as const
                      ).map((option) => (
                        <Button
                          key={option.value}
                          type="button"
                          variant={accountType === option.value ? "social" : "glass"}
                          onClick={() => setAccountType(option.value as AccountType)}
                        >
                          {option.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email-up">{t("auth.email")}</Label>
                    <Input
                      id="email-up"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password-up">{t("auth.password")}</Label>
                    <Input
                      id="password-up"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t("auth.passwordPlaceholder")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password-confirm">{t("auth.confirmPassword")}</Label>
                    <Input
                      id="password-confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                  {feedback}
                  <Button type="submit" variant="live" className="w-full" disabled={busy}>
                    {t("auth.createAccount")}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t("auth.or")}
              <span className="h-px flex-1 bg-border" />
            </div>

            <Button
              variant="glass"
              className="w-full"
              disabled={busy}
              onClick={() => handleGoogle(false)}
            >
              {t("auth.continueWithGoogle")}
            </Button>

            <Button
              variant="ghost"
              className="mt-2 w-full text-xs text-muted-foreground"
              disabled={busy}
              onClick={() => handleGoogle(true)}
            >
              {t("auth.useAnotherAccount")}
            </Button>
          </>
        )}
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground">
        {t("auth.terms")}{" "}
        <Link to="/welcome" className="text-social">
          {t("auth.howItWorks")}
        </Link>
      </p>
    </div>
  );
}
