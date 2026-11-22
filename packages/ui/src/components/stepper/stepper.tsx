import { Fragment, memo } from 'react';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';

export interface StepperProps {
  steps: readonly string[];
  /** Index of the current step, starting at zero. */
  current: number;
  label?: string;
}

export const Stepper = memo(function Stepper({ steps, current, label = '步骤' }: StepperProps) {
  return (
    <ol
      data-slot="stepper"
      aria-label={label}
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
                index === current && 'border-transparent bg-primary text-primary-foreground',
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
