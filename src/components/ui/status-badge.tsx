import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * One badge primitive for every status pill in the product (Section 9).
 * Radius, typography and paddings are fixed here so cards never drift apart.
 */
export type StatusTone = "neutral" | "live" | "social" | "warning" | "success" | "danger";

const toneClass: Record<StatusTone, string> = {
  neutral: "border-border bg-muted/70 text-muted-foreground",
  live: "border-live/30 bg-live/10 text-live",
  social: "border-social/30 bg-social/10 text-social",
  warning: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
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
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.68rem] font-medium whitespace-nowrap",
        toneClass[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
