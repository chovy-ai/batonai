import { memo } from 'react';
import {
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  GitPullRequestDraft,
  TriangleAlert,
} from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { PullRequestStatusKind } from './pull-request-presentation';

export interface PullRequestStatusIconProps {
  readonly status: PullRequestStatusKind;
  readonly isDraft?: boolean;
  readonly hasConflicts?: boolean;
  readonly label?: string;
  readonly conflictLabel?: string;
  readonly size?: 'sm' | 'default';
  readonly className?: string;
}

function resolveVisual(status: PullRequestStatusKind, isDraft: boolean) {
  if (status === 'open' && isDraft) {
    return { Icon: GitPullRequestDraft, tone: 'text-muted-foreground' };
  }
  if (status === 'merged') {
    return { Icon: GitMerge, tone: 'text-pr-merged' };
  }
  if (status === 'closed') {
    return { Icon: GitPullRequestClosed, tone: 'text-destructive' };
  }
  return { Icon: GitPullRequestArrow, tone: 'text-success-foreground' };
}

export const PullRequestStatusIcon = memo(function PullRequestStatusIcon({
  status,
  isDraft = false,
  hasConflicts = false,
  label,
  conflictLabel,
  size = 'default',
  className,
}: PullRequestStatusIconProps) {
  const { Icon, tone } = resolveVisual(status, isDraft);
  const showConflict = hasConflicts && status === 'open' && !isDraft;
  const iconSizeClass = size === 'sm' ? 'size-3' : 'size-4';

  const statusGlyph = (
    <Icon
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={!label}
      className={cn(iconSizeClass, 'shrink-0', tone)}
    />
  );

  const conflictGlyph = showConflict ? (
    <span className="absolute -right-1 -bottom-1 inline-flex">
      {conflictLabel ? (
        <SharedTooltipTrigger label={conflictLabel}>
          <span className="inline-flex shrink-0">
            <TriangleAlert
              role="img"
              aria-label={conflictLabel}
              className="size-3 shrink-0 fill-background text-destructive [stroke-width:2.5]"
            />
          </span>
        </SharedTooltipTrigger>
      ) : (
        <TriangleAlert
          aria-hidden
          className="size-3 shrink-0 fill-background text-destructive [stroke-width:2.5]"
        />
      )}
    </span>
  ) : null;

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center',
        size === 'default' && 'w-4',
        className,
      )}
    >
      {label ? (
        <SharedTooltipTrigger label={label}>
          <span className="inline-flex shrink-0">{statusGlyph}</span>
        </SharedTooltipTrigger>
      ) : (
        statusGlyph
      )}
      {conflictGlyph}
    </span>
  );
});
