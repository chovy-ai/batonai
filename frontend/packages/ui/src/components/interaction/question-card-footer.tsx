import { memo } from 'react';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';
import type { QuestionCardLabels } from './question-card-helpers';

export interface QuestionCardFooterProps {
  readonly labels: QuestionCardLabels;
  readonly isResponding: boolean;
  readonly stepIndex: number;
  readonly isLastStep: boolean;
  readonly canProceed: boolean;
  readonly canSubmit: boolean;
  readonly onCancel: () => void;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly onSubmit: () => void;
}

export const QuestionCardFooter = memo(function QuestionCardFooter({
  labels,
  isResponding,
  stepIndex,
  isLastStep,
  canProceed,
  canSubmit,
  onCancel,
  onPrev,
  onNext,
  onSubmit,
}: QuestionCardFooterProps) {
  return (
    <div className="flex items-center justify-between gap-2 pt-0.5">
      <Button variant="ghost" size="xs" disabled={isResponding} onClick={onCancel}>
        {labels.cancel}
      </Button>
      <div className="flex items-center gap-1.5">
        {stepIndex > 0 ? (
          <Button variant="outline" size="xs" disabled={isResponding} onClick={onPrev}>
            {labels.previous}
          </Button>
        ) : null}
        {!isLastStep ? (
          <Button size="xs" disabled={isResponding || !canProceed} onClick={onNext}>
            {labels.next}
          </Button>
        ) : (
          <Button size="xs" disabled={isResponding || !canSubmit} onClick={onSubmit}>
            {isResponding ? <Spinner className="size-3" /> : null}
            <span>{labels.submit}</span>
          </Button>
        )}
      </div>
    </div>
  );
});
