import { cn } from "@/lib/utils";

type SectionProps = {
  title: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
};

export function Section({ title, hint, className, children }: SectionProps) {
  return (
    <section className={cn("mt-8 first:mt-4", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[0.95rem] font-semibold tracking-tight">{title}</h2>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

export function GlassCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("surface-card min-w-0 overflow-hidden rounded-2xl p-4", className)}>{children}</div>;
}

/**
 * C. Utility rows — settings and list utilities share ONE bordered container
 * with hairline dividers instead of a stack of large cards.
 */
export function RowGroup({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("row-group min-w-0 overflow-hidden rounded-2xl", className)}>{children}</div>;
}

export function UtilityRow({
  title,
  description,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("px-4 py-3.5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{title}</p>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <GlassCard className="flex flex-col items-center gap-1.5 py-9 text-center">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="max-w-xs text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </GlassCard>
  );
}
