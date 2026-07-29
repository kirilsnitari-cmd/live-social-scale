import logoAsset from "@/assets/live-social-logo.png.asset.json";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
  /** Adds the signature neon halo behind the mark. */
  glow?: boolean;
  alt?: string;
};

/** Official Live Social brand icon — the pink-to-blue signal pin. */
export function BrandMark({ className, glow, alt = "Live Social" }: BrandMarkProps) {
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

export function BrandLockup({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandMark className="size-7" alt="" />
      <span className="font-display text-base font-semibold tracking-tight">
        <span className="text-gradient-live">Live</span> Social
      </span>
    </span>
  );
}
