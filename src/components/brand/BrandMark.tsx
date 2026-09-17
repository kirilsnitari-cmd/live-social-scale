import { cn } from "@/lib/utils";

/** Canonical LiveSocial in-app mark (clean minimal gradient pin, no signal waves). */
export const BRAND_MARK_SRC = "/brand/livesocial-mark-minimal.png";

type BrandMarkProps = {
  className?: string;
  /** Adds the signature neon halo behind the mark. */
  glow?: boolean;
  alt?: string;
};

/** Canonical LiveSocial mark: one gradient pin, no rings, readable at 24px. */
export function BrandMark({ className, glow, alt = "LiveSocial" }: BrandMarkProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center border-0 bg-transparent shadow-none outline-none",
        className,
      )}
    >
      {glow ? (
        <span
          className="bg-gradient-live absolute inset-0 rounded-full opacity-35 blur-2xl"
          aria-hidden
        />
      ) : null}
      <img
        src={BRAND_MARK_SRC}
        alt={alt}
        className="relative size-full border-0 bg-transparent object-contain object-center shadow-none outline-none"
        draggable={false}
      />
    </span>
  );
}

/**
 * Canonical lockup: the existing colourful mark plus a graphite "LiveSocial"
 * wordmark. The word itself never carries a gradient or a glow — the symbol is
 * the only coloured element, which is what makes the pairing read as a brand.
 */
export function BrandLockup({
  className,
  size = "sm",
}: {
  className?: string;
  size?: "sm" | "lg";
}) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center border-0 bg-transparent shadow-none outline-none",
        size === "lg" ? "gap-2.5" : "gap-2",
        className,
      )}
    >
      <BrandMark className={size === "lg" ? "size-9" : "size-7"} alt="" />
      <span
        className={cn(
          "font-display text-foreground leading-none font-semibold tracking-tight",
          size === "lg" ? "text-2xl" : "text-base",
        )}
      >
        LiveSocial
      </span>
    </span>
  );
}
