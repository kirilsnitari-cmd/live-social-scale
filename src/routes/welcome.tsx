import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, MapPin, Radio, ShieldCheck, Sparkles, Store, Users } from "lucide-react";

import { BrandMark } from "@/components/brand/BrandMark";
import { DemoMap } from "@/components/welcome/DemoMap";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useAuth";

export const Route = createFileRoute("/welcome")({
  head: () => ({
    meta: [
      { title: "Live Social — живые намерения рядом с вами" },
      {
        name: "description",
        content:
          "Live Social показывает, что происходит вокруг прямо сейчас: люди, сообщества, события и места на живой карте. Начните за 30 секунд.",
      },
      { property: "og:title", content: "Live Social — живые намерения рядом с вами" },
      {
        property: "og:description",
        content:
          "Карта живых намерений: люди, сообщества, события и места, которые активны прямо сейчас.",
      },
    ],
  }),
  component: WelcomePage,
});

const highlights = [
  {
    icon: Radio,
    accent: "live" as const,
    title: "Live-статусы",
    text: "Скажите, чего хотите сейчас — и найдите тех, кто хочет того же.",
  },
  {
    icon: Users,
    accent: "social" as const,
    title: "Сообщества",
    text: "Живые круги по интересам вместо ленты подписчиков.",
  },
  {
    icon: Store,
    accent: "social" as const,
    title: "Места и бизнес",
    text: "Заведения показывают реальную активность и собирают аудиторию.",
  },
];

function WelcomePage() {
  const navigate = useNavigate();
  const { session, loading } = useSession();

  useEffect(() => {
    if (!loading && session) navigate({ to: "/" });
  }, [loading, session, navigate]);

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2">
          <BrandMark className="size-9" glow alt="" />
          <span className="font-display text-lg font-semibold tracking-tight">
            <span className="text-gradient-live">Live</span> Social
          </span>
        </span>
        <Link to="/auth" className="text-xs font-medium text-muted-foreground">
          Уже с нами? Войти
        </Link>
      </header>

      <section className="mt-6">
        <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 text-live" aria-hidden />
          Живые намерения вместо подписчиков
        </span>
        <h1 className="mt-4 text-[2rem] leading-[1.1] font-bold">
          Что происходит <span className="text-gradient-live">рядом</span> прямо сейчас
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Люди, сообщества, события и места на одной живой карте. Без бесконечной ленты — только то,
          что можно сделать сегодня.
        </p>
      </section>

      <div className="mt-5">
        <DemoMap />
        <p className="mt-2 text-center text-[0.7rem] text-muted-foreground">
          Коснитесь точек и фильтров, чтобы осмотреться
        </p>
      </div>

      <section className="mt-6 grid gap-3">
        {highlights.map((item) => (
          <div key={item.title} className="glass flex items-start gap-3 rounded-3xl p-4">
            <span
              className={`grid size-10 shrink-0 place-items-center rounded-2xl ${
                item.accent === "live" ? "bg-live/15 text-live" : "bg-social/15 text-social"
              }`}
            >
              <item.icon className="size-4.5" aria-hidden />
            </span>
            <div>
              <p className="text-sm font-semibold">{item.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.text}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="mt-7 flex flex-col gap-3">
        <Button variant="live" size="lg" className="w-full" asChild>
          <Link to="/auth">
            Начать <ArrowRight className="size-4" />
          </Link>
        </Button>
        <Button variant="glass" size="lg" className="w-full" asChild>
          <Link to="/">
            <MapPin className="size-4 text-social" /> Сначала осмотреться
          </Link>
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-center text-[0.7rem] text-muted-foreground">
          <ShieldCheck className="size-3.5" aria-hidden /> Статусы живут пару часов и исчезают
        </p>
      </div>
    </div>
  );
}
