import { memo } from 'react';
import { GitPullRequestArrow, Terminal } from '../../icons';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyHeader } from '../empty/empty-header';
import { EmptyMedia } from '../empty/empty-media';
import { EmptyTitle } from '../empty/empty-title';
import { RefreshIcon } from '../refresh-icon/refresh-icon';

export interface PullRequestUnavailableProps {
  readonly title: string;
  readonly description: string;
  readonly commandHint?: string;
  readonly retryLabel: string;
  readonly refreshing?: boolean;
  readonly onRetry: () => void;
}

export const PullRequestUnavailable = memo(function PullRequestUnavailable({
  title,
  description,
  commandHint,
  retryLabel,
  refreshing = false,
  onRetry,
}: PullRequestUnavailableProps) {
  return (
    <Empty className="min-h-0 flex-1 justify-center">
      <EmptyMedia variant="icon">
        <GitPullRequestArrow aria-hidden />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {commandHint ? (
        <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1 font-mono text-xs text-foreground">
          <Terminal aria-hidden className="size-3.5 text-muted-foreground" />
          <code>{commandHint}</code>
        </div>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        onClick={onRetry}
        disabled={refreshing}
        aria-busy={refreshing}
      >
        <RefreshIcon size="sm" refreshing={refreshing} />
        <span>{retryLabel}</span>
      </Button>
    </Empty>
  );
});
