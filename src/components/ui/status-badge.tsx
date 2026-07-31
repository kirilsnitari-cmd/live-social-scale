import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * One badge primitive for every status pill in the product (Section 9).
 * Radius, typography and paddings are fixed here so cards never drift apart.
 */
export type StatusTone = "neutral" | "live" | "social" | "warning" | "success" | "danger";

const toneClass: Record<StatusTone, string> = {
  neutral: "border-border/60 bg-white/5 text-muted-foreground",
  live: "border-live/40 bg-live/10 text-live",
  social: "border-social/40 bg-social/10 text-social",
  warning: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  success: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  danger: "border-destructive/40 bg-destructive/10 text-destructive",
};

export function StatusBadge({
  tone = "neutral",
  icon,
  className,
  children,
}: {
  tone?: StatusTone;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.65rem] font-semibold whitespace-nowrap",
        toneClass[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
