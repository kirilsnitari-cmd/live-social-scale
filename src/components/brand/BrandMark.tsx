import logoAsset from "@/assets/live-social-mark.png.asset.json";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
  /** Adds the signature neon halo behind the mark. */
  glow?: boolean;
  alt?: string;
};

/** Canonical LiveSocial mark: one gradient pin, no rings, readable at 24px. */
export function BrandMark({ className, glow, alt = "LiveSocial" }: BrandMarkProps) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)}>
      {glow ? (
        <span
          className="bg-gradient-live absolute inset-0 rounded-full opacity-35 blur-2xl"
          aria-hidden
        />
      ) : null}
      <img
        src={logoAsset.url}
        alt={alt}
        className="relative size-full object-contain"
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
      className={cn("inline-flex items-center", size === "lg" ? "gap-2.5" : "gap-2", className)}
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
