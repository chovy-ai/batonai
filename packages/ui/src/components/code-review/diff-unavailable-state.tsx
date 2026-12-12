import { memo } from 'react';
import { ExternalLink, FileCode2, TriangleAlert } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyHeader } from '../empty/empty-header';
import { EmptyTitle } from '../empty/empty-title';
import { Link } from '../link/link';
import { RefreshIcon } from '../refresh-icon/refresh-icon';

export interface DiffUnavailableStateProps {
  readonly path?: string;
  readonly title: string;
  readonly description: string;
  readonly statusBadge?: string;
  readonly retryLabel?: string;
  readonly openExternalLabel?: string;
  readonly externalUrl?: string;
  readonly technicalDetailsLabel?: string;
  readonly technicalDetails?: string;
  readonly onRetry?: () => void;
}

export const DiffUnavailableState = memo(function DiffUnavailableState({
  path,
  title,
  description,
  statusBadge,
  retryLabel,
  openExternalLabel,
  externalUrl,
  technicalDetailsLabel,
  technicalDetails,
  onRetry,
}: DiffUnavailableStateProps) {
  if (path) {
    return (
      <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3 text-xs">
        <div className="flex items-center gap-2 font-mono text-foreground">
          <FileCode2 aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{path}</span>
          {statusBadge ? (
            <Badge size="sm" variant="secondary">
              {statusBadge}
            </Badge>
          ) : null}
        </div>
        <p className="font-medium text-foreground">{title}</p>
        <p className="text-muted-foreground">{description}</p>
      </div>
    );
  }

  return (
    <Empty size="compact" className="min-h-full" role="status">
      <div className="flex size-11 items-center justify-center rounded-full bg-warning-surface text-warning">
        <TriangleAlert aria-hidden className="size-5" />
      </div>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {onRetry || externalUrl ? (
        <div className="flex flex-wrap justify-center gap-2">
          {onRetry && retryLabel ? (
            <Button size="sm" variant="default" onClick={onRetry}>
              <RefreshIcon />
              {retryLabel}
            </Button>
          ) : null}
          {externalUrl && openExternalLabel ? (
            <Button
              size="sm"
              variant="outline"
              render={<Link href={externalUrl} target="_blank" rel="noopener noreferrer" />}
            >
              <ExternalLink aria-hidden />
              {openExternalLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
      {technicalDetails && technicalDetailsLabel ? (
        <details className="w-full max-w-lg text-xs text-muted-foreground">
          <summary className="mx-auto w-fit cursor-pointer rounded-sm -outline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            {technicalDetailsLabel}
          </summary>
          <pre className="scrollbar-gutter-both mt-3 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-3 text-start font-mono text-xs">
            {technicalDetails}
          </pre>
        </details>
      ) : null}
    </Empty>
  );
});
