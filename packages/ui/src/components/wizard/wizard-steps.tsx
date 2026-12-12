import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';

function stepBadgeClass(done: boolean, active: boolean): string {
  if (done) {
    return 'bg-primary text-primary-foreground ring-primary';
  }
  if (active) {
    return 'bg-primary/10 text-primary ring-primary/30';
  }
  return 'bg-card text-muted-foreground ring-scrim/10 dark:bg-on-solid/5 dark:ring-on-solid/10';
}

function buildStepClass(interactive: boolean, active: boolean): string {
  return cn(
    'flex w-full min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-sm:justify-center max-sm:px-2',
    interactive &&
      'cursor-pointer hover:bg-card disabled:cursor-default disabled:hover:bg-transparent',
    active &&
      'bg-card text-foreground shadow-xs ring-1 ring-inset ring-scrim/5 hover:bg-card dark:shadow-none dark:ring-on-solid/5',
  );
}

export const WizardSteps = memo(function WizardSteps({
  steps,
  currentStep,
  summaries,
  showSummaries = false,
  onStepChange,
  isStepDisabled,
}: {
  readonly steps: readonly string[];
  readonly currentStep: number;
  readonly summaries?: readonly (string | null)[];
  readonly showSummaries?: boolean;
  readonly isStepDisabled?: (step: number) => boolean;
  readonly onStepChange?: (step: number) => void;
}) {
  const t = useTranslator(uiMessages);
  const handleSelect = usePersistCallback((index: number) => {
    onStepChange?.(index);
  });

  return (
    <ol
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-background p-1 ring-1 ring-scrim/5 dark:bg-on-solid/4 dark:ring-on-solid/5"
      aria-label={t('wizardProgress')}
    >
      {steps.map((step, index) => {
        const done = index < currentStep;
        const active = index === currentStep;
        const summary = done ? summaries?.[index] : null;
        const label = summary
          ? t('wizardStepSummary', { step, number: index + 1, summary })
          : t('wizardStep', { step, number: index + 1 });
        const stepClass = buildStepClass(Boolean(onStepChange), active);
        const content = (
          <>
            <span
              className={cn(
                'grid size-5 shrink-0 place-items-center rounded-full text-sm font-medium ring-1',
                stepBadgeClass(done, active),
              )}
              aria-hidden
            >
              {done ? <Check className="size-4 shrink-0" /> : index + 1}
            </span>
            <span
              className={cn(
                'min-w-0 truncate text-sm font-medium max-sm:hidden',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {step}
              {showSummaries && summary ? `: ${summary}` : null}
            </span>
          </>
        );
        return (
          <li key={step} className="min-w-0">
            {onStepChange ? (
              <button
                type="button"
                disabled={isStepDisabled?.(index)}
                className={stepClass}
                aria-current={active ? 'step' : undefined}
                aria-label={label}
                onClick={() => handleSelect(index)}
              >
                {content}
              </button>
            ) : (
              <div className={stepClass} aria-current={active ? 'step' : undefined}>
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
});
