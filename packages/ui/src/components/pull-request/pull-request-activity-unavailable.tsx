import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { RefreshIcon } from '../refresh-icon/refresh-icon';

export interface PullRequestActivityUnavailableProps {
  readonly title: string;
  readonly error: string;
  readonly retryLabel: string;
  readonly compact?: boolean;
  readonly onRetry: () => void;
}

export const PullRequestActivityUnavailable = memo(function PullRequestActivityUnavailable({
  title,
  error,
  retryLabel,
  compact = false,
  onRetry,
}: PullRequestActivityUnavailableProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 text-center',
        compact ? 'py-3' : 'min-h-48 px-4 py-10',
      )}
    >
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="max-w-md text-xs text-muted-foreground">{error}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        <RefreshIcon aria-hidden size="sm" />
        <span>{retryLabel}</span>
      </Button>
    </div>
  );
});
