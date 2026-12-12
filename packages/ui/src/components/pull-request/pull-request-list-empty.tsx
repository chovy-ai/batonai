import { memo } from 'react';
import { GitPullRequestArrow, RotateCcw } from '../../icons';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyHeader } from '../empty/empty-header';
import { EmptyMedia } from '../empty/empty-media';
import { EmptyTitle } from '../empty/empty-title';

export interface PullRequestListEmptyProps {
  readonly title: string;
  readonly description: string;
  readonly clearLabel?: string;
  readonly showClearAction?: boolean;
  readonly onClearFilters?: () => void;
}

export const PullRequestListEmpty = memo(function PullRequestListEmpty({
  title,
  description,
  clearLabel,
  showClearAction = false,
  onClearFilters,
}: PullRequestListEmptyProps) {
  return (
    <Empty className="min-h-0 flex-1 justify-center">
      <EmptyMedia variant="icon">
        <GitPullRequestArrow aria-hidden />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {showClearAction && clearLabel && onClearFilters ? (
        <Button size="sm" variant="outline" onClick={onClearFilters}>
          <RotateCcw aria-hidden className="size-3.5" />
          <span>{clearLabel}</span>
        </Button>
      ) : null}
    </Empty>
  );
});
