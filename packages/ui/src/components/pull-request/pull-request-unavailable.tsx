import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, GitPullRequestArrow, Terminal } from '../../icons';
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
  readonly retryLabel?: string;
  readonly externalUrl?: string;
  readonly externalLabel?: string;
  readonly refreshing?: boolean;
  readonly onRetry?: () => void;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestUnavailable = memo(function PullRequestUnavailable({
  title,
  description,
  commandHint,
  retryLabel,
  externalUrl,
  externalLabel,
  refreshing = false,
  onRetry,
  onOpenExternal,
}: PullRequestUnavailableProps) {
  const handleOpenExternal = usePersistCallback(() => {
    if (externalUrl) {
      onOpenExternal?.(externalUrl);
    }
  });

  return (
    <Empty className="scrollbar-gutter-both min-h-0 flex-1 justify-center-safe overflow-y-auto [&>*]:shrink-0">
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
      {(retryLabel && onRetry) || (externalUrl && externalLabel && onOpenExternal) ? (
        <div className="flex flex-wrap justify-center gap-2">
          {retryLabel && onRetry ? (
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
          ) : null}
          {externalUrl && externalLabel && onOpenExternal ? (
            <Button size="sm" variant="outline" onClick={handleOpenExternal}>
              <ExternalLink aria-hidden className="size-3.5" />
              <span>{externalLabel}</span>
            </Button>
          ) : null}
        </div>
      ) : null}
    </Empty>
  );
});
