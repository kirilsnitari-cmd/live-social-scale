import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Radio, Sparkles, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { BrandMark } from "@/components/brand/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useSignOut } from "@/hooks/useAuth";

const searchSchema = z.object({
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Вход в Live Social" },
      {
        name: "description",
        content:
          "Войдите в Live Social, чтобы делиться живыми намерениями, вступать в сообщества и находить места рядом.",
      },
      { property: "og:title", content: "Вход в Live Social" },
      {
        property: "og:description",
        content: "Живые намерения вместо подписчиков. Присоединяйтесь к Live Social.",
      },
    ],
  }),
  component: AuthPage,
});

type AccountType = "user" | "business";

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const { session, loading } = useSession();
  const signOutFully = useSignOut();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("user");
  const [busy, setBusy] = useState(false);

  const safeRedirect = redirect && redirect.startsWith("/") ? redirect : "/";

  useEffect(() => {
    if (!loading && session) navigate({ to: safeRedirect });
  }, [loading, session, navigate, safeRedirect]);

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return toast.error(error.message);
    navigate({ to: safeRedirect });
  }

  async function handleSignUp(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { display_name: displayName, account_type: accountType },
      },
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Аккаунт создан. Проверьте почту, если требуется подтверждение.");
  }

  async function handleGoogle(switchAccount = false) {
    setBusy(true);
    // An explicit tap must never silently reuse the last Google account.
    if (switchAccount) await signOutFully();
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
      extraParams: { prompt: "select_account" },
    });
    setBusy(false);
    if (result.error) return toast.error("Не удалось войти через Google");
    if (result.redirected) return;
    navigate({ to: safeRedirect });
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col justify-between px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8">
      <header className="pt-6">
        <BrandMark className="size-16" glow alt="" />
        <span className="glass mt-5 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 text-live" aria-hidden />
          Живые намерения вместо подписчиков
        </span>
        <h1 className="mt-4 text-4xl leading-tight font-bold">
          <span className="text-gradient-live">Live</span> Social
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Находите людей, сообщества и места, которые живут прямо сейчас — рядом с вами.
        </p>
        <div className="mt-5 flex gap-2 text-xs text-muted-foreground">
          <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5">
            <Radio className="size-3.5 text-live" aria-hidden /> Live-статусы
          </span>
          <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5">
            <Users className="size-3.5 text-social" aria-hidden /> Сообщества
          </span>
        </div>
      </header>

      <div className="glass mt-8 rounded-3xl p-5">
        <Tabs defaultValue="signin">
          <TabsList className="grid w-full grid-cols-2 rounded-2xl">
            <TabsTrigger value="signin" className="rounded-xl">
              Вход
            </TabsTrigger>
            <TabsTrigger value="signup" className="rounded-xl">
              Регистрация
            </TabsTrigger>
          </TabsList>

          <TabsContent value="signin">
            <form className="mt-5 space-y-4" onSubmit={handleSignIn}>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Пароль</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <Button type="submit" variant="live" className="w-full" disabled={busy}>
                Войти
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="signup">
            <form className="mt-5 space-y-4" onSubmit={handleSignUp}>
              <div className="space-y-2">
                <Label htmlFor="name">Имя или название</Label>
                <Input
                  id="name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Как вас показывать"
                />
              </div>
              <div className="space-y-2">
                <Label>Тип аккаунта</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "user", label: "Человек" },
                      { value: "business", label: "Бизнес" },
                    ] as const
                  ).map((option) => (
                    <Button
                      key={option.value}
                      type="button"
                      variant={accountType === option.value ? "social" : "glass"}
                      onClick={() => setAccountType(option.value)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email-up">Email</Label>
                <Input
                  id="email-up"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password-up">Пароль</Label>
                <Input
                  id="password-up"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Минимум 6 символов"
                />
              </div>
              <Button type="submit" variant="live" className="w-full" disabled={busy}>
                Создать аккаунт
              </Button>
            </form>
          </TabsContent>
        </Tabs>

        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          или
          <span className="h-px flex-1 bg-border" />
        </div>

        <Button
          variant="glass"
          className="w-full"
          disabled={busy}
          onClick={() => handleGoogle(false)}
        >
          Продолжить с Google
        </Button>

        <Button
          variant="ghost"
          className="mt-2 w-full text-xs text-muted-foreground"
          disabled={busy}
          onClick={() => handleGoogle(true)}
        >
          Войти с другого аккаунта
        </Button>
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground">
        Продолжая, вы соглашаетесь с правилами сообщества.{" "}
        <Link to="/welcome" className="text-social">
          Как это работает
        </Link>
      </p>
    </div>
  );
}
