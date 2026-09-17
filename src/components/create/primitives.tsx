import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Pill selector used across every creation form. */
export function Chip({
  active,
  accent = "live",
  onClick,
  children,
}: {
  active: boolean;
  accent?: "live" | "social";
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300 active:scale-95",
        active
          ? accent === "live"
            ? "bg-gradient-live text-live-foreground"
            : "bg-social text-social-foreground"
          : "glass text-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      {children}
      {hint ? <p className="text-[0.65rem] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function FormCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("night-panel space-y-4 rounded-3xl p-4", className)}>{children}</div>;
}
