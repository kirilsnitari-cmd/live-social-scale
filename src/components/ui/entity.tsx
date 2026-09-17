/**
 * Shared presentational primitives for the image-led entity language.
 *
 * Every list on Discover, Community and Profile renders the same three parts:
 * a square media thumb (real cover when the entity has one, tasteful branded
 * fallback when it does not), a typographic block (name → meta), and an
 * optional compact right-hand slot. Purely visual: no data fetching, no logic.
 */
import type { ReactNode } from "react";
import { Users, CalendarDays, MapPin, Radio } from "lucide-react";

import { cn } from "@/lib/utils";

export type EntityAccent = "violet" | "live" | "social" | "mint";

const fallbackIcon = {
  community: Users,
  event: CalendarDays,
  place: MapPin,
  live: Radio,
} as const;

const accentTint: Record<EntityAccent, string> = {
  violet: "bg-violet/12 text-violet",
  live: "bg-live/12 text-live",
  social: "bg-social/12 text-social",
  mint: "bg-mint/12 text-mint",
};

/**
 * Branded fallback artwork. Entities without a real cover still get a piece of
 * image-led colour — a soft two/three-hue mesh chosen deterministically from
 * the entity name, so the same community always looks the same.
 */
const artClasses = ["art-social", "art-sport", "art-outdoor", "art-wellness", "art-network"];

function artFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100003;
  return artClasses[hash % artClasses.length];
}

/**
 * The one media slot. A missing image never makes a card taller — it renders
 * the same square filled with branded mesh artwork and a category glyph.
 */
export function EntityThumb({
  src,
  kind = "community",
  accent = "violet",
  size = "md",
  seed,
  className,
}: {
  src?: string | null;
  kind?: keyof typeof fallbackIcon;
  accent?: EntityAccent;
  size?: "sm" | "md" | "lg";
  /** Stable string (usually the entity name) used to pick fallback artwork. */
  seed?: string | null;
  className?: string;
}) {
  const Icon = fallbackIcon[kind];
  const box =
    size === "sm" ? "size-12 rounded-xl" : size === "lg" ? "size-20 rounded-2xl" : "size-16 rounded-2xl";
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden",
        box,
        src ? "bg-muted" : cn(accentTint[accent], artFor(seed || kind)),
        className,
      )}
      aria-hidden
    >
      {src ? (
        <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        <Icon
          className={cn(
            "text-live-foreground/85 drop-shadow-sm",
            size === "sm" ? "size-4" : size === "lg" ? "size-7" : "size-6",
          )}
        />
      )}
    </span>
  );
}

/** Overlapping people, the social signal that a list of names cannot carry. */
export function AvatarStack({
  people,
  max = 5,
  total,
  size = "sm",
  className,
}: {
  people: { key: string; image?: string | null; label?: string | null }[];
  max?: number;
  /** Real total when it is larger than the visible avatars. */
  total?: number | null;
  size?: "sm" | "md";
  className?: string;
}) {
  if (!people.length) return null;
  const shown = people.slice(0, max);
  const rest = Math.max(0, (total ?? people.length) - shown.length);
  const box = size === "md" ? "size-9 text-[0.6rem]" : "size-7 text-[0.55rem]";
  return (
    <span className={cn("flex items-center", className)}>
      {shown.map((person) => (
        <span
          key={person.key}
          title={person.label ?? undefined}
          className={cn(
            "bg-violet/12 text-violet ring-background -ml-1.5 grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold ring-2 first:ml-0",
            box,
          )}
        >
          {person.image ? (
            <img
              src={person.image}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover"
            />
          ) : (
            (person.label ?? "?").slice(0, 1).toUpperCase()
          )}
        </span>
      ))}
      {rest > 0 ? (
        <span
          className={cn(
            "bg-muted ring-background -ml-1.5 grid shrink-0 place-items-center rounded-full font-semibold text-muted-foreground ring-2",
            box,
          )}
        >
          +{rest > 99 ? 99 : rest}
        </span>
      ) : null}
    </span>
  );
}

/** Tiny pink LIVE marker — the only place ALL CAPS is allowed. */
export function LivePip({ label }: { label: string }) {
  return (
    <span className="text-live inline-flex items-center gap-1 text-[0.62rem] font-bold tracking-wide uppercase">
      <span className="bg-live size-1.5 animate-pulse rounded-full" aria-hidden />
      {label}
    </span>
  );
}

/**
 * Compact entity row: thumb + hierarchy + optional right slot, on ONE surface
 * (never a card inside a card).
 */
export function EntityRow({
  media,
  title,
  meta,
  detail,
  badge,
  right,
  className,
}: {
  media: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  detail?: ReactNode;
  badge?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      {media}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold">{title}</span>
          {badge}
        </div>
        {meta ? (
          <div className="mt-0.5 truncate text-xs text-muted-foreground">{meta}</div>
        ) : null}
        {detail ? <div className="mt-1 flex items-center gap-2">{detail}</div> : null}
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  );
}
