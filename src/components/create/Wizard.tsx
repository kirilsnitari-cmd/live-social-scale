import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";

export type WizardStep = {
  id: string;
  /** Short label shown in the progress line. */
  label: string;
  /** Sub-line explaining what to do on this step. */
  hint?: string;
  /** Step cannot be left until this is true. */
  valid: boolean;
  /** Inline error shown under the content when the user tries to continue. */
  error?: string | null;
  content: ReactNode;
};

/**
 * Guided creation flow: one decision per screen, validated before continuing.
 * All creation forms share it so the rhythm and controls never drift apart.
 */
export function Wizard({
  steps,
  submitLabel,
  submitting,
  onSubmit,
  submitIcon,
}: {
  steps: WizardStep[];
  submitLabel: string;
  submitting?: boolean;
  onSubmit: () => void;
  submitIcon?: ReactNode;
}) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [touched, setTouched] = useState(false);
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index === steps.length - 1;

  const go = (next: number) => {
    setTouched(false);
    setIndex(Math.max(0, Math.min(steps.length - 1, next)));
  };

  const advance = () => {
    if (!step.valid) return setTouched(true);
    if (last) return onSubmit();
    go(index + 1);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-1.5" aria-hidden>
          {steps.map((item, i) => (
            <span
              key={item.id}
              className={cn(
                "h-1 flex-1 rounded-full transition-all duration-300",
                i < index
                  ? "bg-live/60"
                  : i === index
                    ? "bg-gradient-live"
                    : "bg-muted-foreground/20",
              )}
            />
          ))}
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold">{step.label}</p>
          <p className="shrink-0 text-[0.65rem] tracking-wide text-muted-foreground uppercase">
            {t("labels.wizardStep", { index: index + 1, total: steps.length })}
          </p>
        </div>
        {step.hint ? <p className="text-xs text-muted-foreground">{step.hint}</p> : null}
      </div>

      <div key={step.id} className="animate-fade-in space-y-4">
        {step.content}
        {touched && !step.valid ? (
          <p className="text-live text-xs">{step.error ?? t("wizard.k1")}</p>
        ) : null}
      </div>

      <div className="flex gap-2">
        {index > 0 ? (
          <Button variant="glass" size="lg" className="shrink-0" onClick={() => go(index - 1)}>
            <ArrowLeft className="size-4" aria-hidden />
            <span className="sr-only">{t("wizard.k2")}</span>
          </Button>
        ) : null}
        <Button variant="live" size="lg" className="flex-1" disabled={submitting} onClick={advance}>
          {last ? (
            <>
              {submitIcon ?? <Check className="size-4" aria-hidden />} {submitLabel}
            </>
          ) : (
            <>
              {t("ui.k97")}
              <ArrowRight className="size-4" aria-hidden />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
