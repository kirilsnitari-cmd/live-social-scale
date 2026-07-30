/**
 * Marks anything produced by the development simulator so a demo citizen can
 * never be mistaken for a real person on any surface.
 */
import { cn } from "@/lib/utils";

export function DemoBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[0.55rem] font-semibold tracking-wide text-amber-300 uppercase",
        className,
      )}
      title="Демо-пользователь симулятора (только для разработки)"
    >
      Демо
    </span>
  );
}
