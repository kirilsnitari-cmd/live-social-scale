import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";

import { BrandMark } from "@/components/brand/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { authErrorMessage } from "@/lib/auth-errors";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password · Live Social" },
      {
        name: "description",
        content: "Choose a new password for your Live Social account and get back to the map.",
      },
      { property: "og:title", content: "Set a new password · Live Social" },
      {
        property: "og:description",
        content: "Complete your password reset and return to Live Social.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

/**
 * Public route reached from the recovery email. Supabase puts the user in a
 * temporary recovery session, so we only need `updateUser`.
 */
function ResetPasswordPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    const hash = window.location.hash;
    // An error in the hash means the link expired before it was opened.
    if (hash.includes("error")) {
      setReady(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setReady(Boolean(data.session));
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) return setError(t("auth.validation.passwordShort"));
    if (password !== confirmPassword) return setError(t("auth.validation.passwordMismatch"));
    setBusy(true);
    const { error: failure } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (failure) return setError(authErrorMessage(failure));
    setDone(true);
    window.setTimeout(() => navigate({ to: "/" }), 1200);
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-center px-5 py-10">
      <BrandMark className="mx-auto size-14" glow alt="" />
      <div className="glass mt-8 space-y-4 rounded-3xl p-5">
        <KeyRound className="size-8 text-live" aria-hidden />
        <h1 className="text-xl font-semibold">{t("auth.resetTitle")}</h1>

        {ready === false ? (
          <>
            <p className="text-sm text-muted-foreground">{t("auth.resetLinkInvalid")}</p>
            <Button
              variant="live"
              className="w-full"
              onClick={() => navigate({ to: "/auth", search: { mode: "forgot" } })}
            >
              {t("auth.sendResetLink")}
            </Button>
          </>
        ) : done ? (
          <p className="text-sm text-social">{t("auth.passwordUpdated")}</p>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit}>
            <p className="text-sm text-muted-foreground">{t("auth.resetBody")}</p>
            <div className="space-y-2">
              <Label htmlFor="new-password">{t("auth.newPassword")}</Label>
              <Input
                id="new-password"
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
              <Label htmlFor="new-password-confirm">{t("auth.confirmPassword")}</Label>
              <Input
                id="new-password-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            {error ? (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              variant="live"
              className="w-full"
              disabled={busy || ready === null}
            >
              {t("auth.updatePassword")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
