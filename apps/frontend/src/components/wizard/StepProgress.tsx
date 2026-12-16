import { cn } from "@/lib/utils";

const STEPS = [1, 2] as const;

interface StepProgressProps {
  currentStep: (typeof STEPS)[number];
  stepLabel?: string;
  stepName: string;
}

/** Where the new-project wizard is: the segments and "STEP N OF 2 · Name". */
export function StepProgress({ currentStep, stepLabel, stepName }: StepProgressProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1" aria-hidden="true">
        {STEPS.map((step) => (
          <div
            key={step}
            className={cn(
              "h-1 w-12 rounded-[2px] transition-colors",
              currentStep >= step ? "bg-primary" : "bg-border"
            )}
          />
        ))}
      </div>
      <h1 className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {stepLabel || `STEP ${currentStep} OF ${STEPS.length}`}
        </span>
        <span aria-hidden="true" className="text-xs text-muted-foreground">
          ·
        </span>
        <span className="font-heading text-lg font-medium text-foreground">{stepName}</span>
      </h1>
    </div>
  );
}
