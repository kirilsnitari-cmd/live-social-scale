import { useEffect, useMemo, useState } from "react";
import { CalendarHeart, Radio, Store, Users } from "lucide-react";

import { BrandMark } from "@/components/brand/BrandMark";
import { cn } from "@/lib/utils";
import { useI18n, type TranslateFn, translate, getLocale } from "@/i18n";

type Layer = "people" | "communities" | "events" | "places";

export const demoLayers: {
  id: Layer;
  label: string;
  icon: typeof Radio;
  accent: "live" | "social";
}[] = [
  { id: "people", label: translate(getLocale(), "demoMap.k1"), icon: Radio, accent: "live" },
  { id: "communities", label: translate(getLocale(), "demoMap.k2"), icon: Users, accent: "social" },
  {
    id: "events",
    label: translate(getLocale(), "demoMap.k3"),
    icon: CalendarHeart,
    accent: "live",
  },
  { id: "places", label: translate(getLocale(), "demoMap.k4"), icon: Store, accent: "social" },
];

type Pin = {
  id: string;
  layer: Layer;
  top: number;
  left: number;
  title: string;
  meta: string;
  delay: number;
};

const pins = (t: TranslateFn): Pin[] => [
  {
    id: "p1",
    layer: "people",
    top: 26,
    left: 24,
    title: t("demoMap.k5"),
    meta: t("demoMap.k6"),
    delay: 0,
  },
  {
    id: "p2",
    layer: "people",
    top: 62,
    left: 18,
    title: t("demoMap.k7"),
    meta: t("demoMap.k8"),
    delay: 0.6,
  },
  {
    id: "p3",
    layer: "communities",
    top: 34,
    left: 66,
    title: t("demoMap.k9"),
    meta: t("demoMap.k10"),
    delay: 1.1,
  },
  {
    id: "p4",
    layer: "communities",
    top: 76,
    left: 58,
    title: "Digital Nomads",
    meta: t("demoMap.k11"),
    delay: 1.6,
  },
  {
    id: "p5",
    layer: "events",
    top: 15,
    left: 55,
    title: t("demoMap.k12"),
    meta: t("demoMap.k13"),
    delay: 0.9,
  },
  {
    id: "p6",
    layer: "events",
    top: 52,
    left: 42,
    title: t("demoMap.k14"),
    meta: t("demoMap.k15"),
    delay: 1.4,
  },
  {
    id: "p7",
    layer: "places",
    top: 44,
    left: 82,
    title: "Bar Signal",
    meta: t("demoMap.k16"),
    delay: 0.3,
  },
  {
    id: "p8",
    layer: "places",
    top: 84,
    left: 30,
    title: "Coffee Loop",
    meta: t("demoMap.k17"),
    delay: 1.9,
  },
];

/**
 * Non-functional, purely presentational preview of the live map.
 * Sells the product before sign-up: sonar pins(t), layer filters, live callout.
 */
export function DemoMap() {
  const { t } = useI18n();
  const [active, setActive] = useState<Layer | "all">("all");
  const [spotlight, setSpotlight] = useState(0);

  const visible = useMemo(
    () => (active === "all" ? pins(t) : pins(t).filter((p) => p.layer === active)),
    [active],
  );

  useEffect(() => {
    const timer = window.setInterval(() => setSpotlight((n) => n + 1), 3200);
    return () => window.clearInterval(timer);
  }, []);

  const featured = visible[spotlight % Math.max(visible.length, 1)] ?? pins(t)[0];

  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-border">
      <div className="bg-surface absolute inset-0" aria-hidden />
      {/* Apple-Maps-like street grid */}
      <div
        className="absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
          backgroundSize: "38px 38px",
        }}
        aria-hidden
      />
      <div
        className="absolute inset-0 opacity-70"
        style={{ backgroundImage: "var(--gradient-aurora)" }}
        aria-hidden
      />
      <div
        className="border-social/25 absolute top-[-18%] left-[-30%] h-[140%] w-[70%] rotate-12 rounded-full border-2 opacity-30"
        aria-hidden
      />
      <div
        className="border-live/25 absolute right-[-25%] bottom-[-30%] h-[120%] w-[65%] -rotate-6 rounded-full border-2 opacity-30"
        aria-hidden
      />

      <div className="relative h-[52dvh] min-h-[340px] w-full">
        {/* You-are-here mark */}
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" aria-hidden>
          <span className="bg-social/40 pulse-ring absolute inset-0 rounded-full" />
          <BrandMark className="relative size-10" glow alt="" />
        </span>

        {visible.map((pin) => {
          const accent = pin.layer === "people" || pin.layer === "events" ? "live" : "social";
          const isFeatured = pin.id === featured?.id;
          return (
            <button
              key={pin.id}
              type="button"
              onClick={() => setSpotlight(visible.indexOf(pin))}
              aria-label={pin.title}
              className="absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-500"
              style={{
                top: `${pin.top}%`,
                left: `${pin.left}%`,
                transform: `translate(-50%, -50%) scale(${isFeatured ? 1.25 : 1})`,
              }}
            >
              <span
                className={cn(
                  "pulse-ring absolute inset-0 rounded-full",
                  accent === "live" ? "bg-live/50" : "bg-social/50",
                )}
                style={{ animationDelay: `${pin.delay}s` }}
                aria-hidden
              />
              <span
                className={cn(
                  "relative block size-3.5 rounded-full ring-2 ring-background/70",
                  accent === "live" ? "bg-live glow-live" : "bg-social glow-social",
                )}
                aria-hidden
              />
            </button>
          );
        })}

        {/* Layer filters */}
        <div className="absolute inset-x-3 top-3 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
          <FilterChip
            label={t("demoMap.k18")}
            active={active === "all"}
            onClick={() => setActive("all")}
          />
          {demoLayers.map((layer) => (
            <FilterChip
              key={layer.id}
              label={layer.label}
              icon={layer.icon}
              accent={layer.accent}
              active={active === layer.id}
              onClick={() => setActive(layer.id)}
            />
          ))}
        </div>

        {/* Live callout */}
        <div
          key={featured?.id}
          className="glass animate-in fade-in slide-in-from-bottom-2 absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-2xl px-4 py-3 duration-500"
        >
          <span className="bg-gradient-live grid size-9 shrink-0 place-items-center rounded-2xl">
            <Radio className="size-4 text-live-foreground" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{featured?.title}</p>
            <p className="truncate text-xs text-muted-foreground">{featured?.meta}</p>
          </div>
          <span className="text-live ml-auto flex items-center gap-1.5 text-[0.65rem] font-semibold tracking-wide uppercase">
            <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
            live
          </span>
        </div>
      </div>
    </div>
  );
}

function FilterChip({
  label,
  icon: Icon,
  accent = "social",
  active,
  onClick,
}: {
  label: string;
  icon?: typeof Radio;
  accent?: "live" | "social";
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "glass inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-300",
        active
          ? accent === "live"
            ? "text-live border-live/40"
            : "text-social border-social/40"
          : "text-muted-foreground",
      )}
    >
      {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
      {label}
    </button>
  );
}
