import { Fragment, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';

export interface StepperProps {
  steps: readonly string[];
  /** Index of the current step, starting at zero. */
  current: number;
  label?: string;
}

export const Stepper = memo(function Stepper({ steps, current, label }: StepperProps) {
  const t = useTranslator(uiMessages);
  return (
    <ol
      data-slot="stepper"
      aria-label={label ?? t('stepperLabel')}
      className="flex min-w-0 items-center gap-2 text-body"
    >
      {steps.map((step, index) => (
        <Fragment key={step}>
          {index > 0 && <li aria-hidden="true" className="hidden h-px w-8 bg-border md:block" />}
          <li
            aria-current={index === current ? 'step' : undefined}
            className={cn(
              'min-w-0 items-center gap-1.5 text-muted-foreground',
              index === current ? 'flex font-medium text-foreground' : 'hidden md:flex',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-4.5 shrink-0 items-center justify-center rounded-full border border-border text-micro tabular-nums',
                index < current &&
                  'border-success-foreground/30 bg-success text-success-foreground',
                index === current && 'border-transparent bg-accent text-accent-foreground',
              )}
            >
              {index < current ? <Check size={12} /> : index + 1}
            </span>
            <span className="truncate">{step}</span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
});
