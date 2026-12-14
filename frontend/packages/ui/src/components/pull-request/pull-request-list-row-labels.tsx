import { memo } from 'react';
import { cn } from '../../lib/cn';
import { PullRequestLabelChip } from './pull-request-label-chip';
import type { PullRequestLabelView } from './pull-request-presentation';

const LABEL_SLOTS = [
  { showClass: '', overflowClass: '@xl/pr-row-meta:hidden' },
  { showClass: 'hidden @xl/pr-row-meta:inline-flex', overflowClass: '@3xl/pr-row-meta:hidden' },
  { showClass: 'hidden @3xl/pr-row-meta:inline-flex', overflowClass: '' },
] as const;

export interface PullRequestListRowLabelsProps {
  readonly labels: readonly PullRequestLabelView[];
}

export const PullRequestListRowLabels = memo(function PullRequestListRowLabels({
  labels,
}: PullRequestListRowLabelsProps) {
  if (labels.length === 0) {
    return null;
  }
  return (
    <span className="flex min-w-0 items-center gap-1">
      {LABEL_SLOTS.map((slot, index) => {
        const label = labels[index];
        if (!label) {
          return null;
        }
        const remaining = labels.length - index - 1;
        return (
          <PullRequestLabelChip key={label.name} label={label} className={slot.showClass}>
            {remaining > 0 ? (
              <span className={cn('shrink-0', slot.overflowClass)}>+{remaining}</span>
            ) : null}
          </PullRequestLabelChip>
        );
      })}
    </span>
  );
});
