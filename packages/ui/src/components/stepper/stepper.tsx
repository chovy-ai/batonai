import { memo } from 'react';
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
      className="flex min-w-0 items-center gap-2 text-caption"
    >
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? 'step' : undefined}
          className="flex min-w-0 items-center gap-1.5 text-muted-foreground aria-current:text-foreground"
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex size-5 shrink-0 items-center justify-center rounded-full border border-border font-medium',
              index < current && 'border-transparent bg-success text-success-foreground',
              index === current && 'border-transparent bg-primary text-primary-foreground',
            )}
          >
            {index < current ? <Check size={12} /> : index + 1}
          </span>
          <span className="truncate">{step}</span>
          {index < steps.length - 1 && <span className="h-px w-3 shrink-0 bg-border" />}
        </li>
      ))}
    </ol>
  );
});
