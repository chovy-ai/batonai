import { memo } from 'react';
import { RotateCw } from '../../icons';
import { Button } from '../button/button';
import { ScrollArea } from '../scroll-area/scroll-area';
import { Skeleton } from '../skeleton/skeleton';
import { DiffHunkRows } from './diff-hunk-rows';
import type {
  DiffFileCardLabels,
  DiffFileEntryView,
  DiffViewMode,
  ParsedUnifiedDiff,
} from './parse-unified-diff';

export interface DiffCardBodyProps {
  readonly entry: DiffFileEntryView;
  readonly parsed: ParsedUnifiedDiff;
  readonly mode: DiffViewMode;
  readonly wordWrap: boolean;
  readonly labels: DiffFileCardLabels;
  readonly onRetry?: () => void;
}

export const DiffCardBody = memo(function DiffCardBody({
  entry,
  parsed,
  mode,
  wordWrap,
  labels,
  onRetry,
}: DiffCardBodyProps) {
  if (entry.loading) {
    return (
      <div role="status" aria-label={labels.loadingDiff} className="space-y-2 bg-code px-3 py-3">
        <Skeleton shape="pill" className="h-2.5 w-3/5" />
        <Skeleton shape="pill" className="h-2.5 w-4/5" />
        <Skeleton shape="pill" className="h-2.5 w-2/5" />
      </div>
    );
  }
  if (entry.error) {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-2 bg-code px-3 py-2.5 text-xs text-destructive-foreground"
      >
        <span className="min-w-0 truncate">{entry.error}</span>
        {onRetry ? (
          <Button variant="outline" size="xs" onClick={onRetry}>
            <RotateCw className="size-3" aria-hidden />
            <span>{labels.retry ?? 'Retry'}</span>
          </Button>
        ) : null}
      </div>
    );
  }
  if (parsed.hunks.length === 0) {
    return <p className="bg-code px-3 py-3 text-xs text-muted-foreground">{labels.emptyDiff}</p>;
  }
  return (
    <ScrollArea
      radius="none"
      chainVerticalScroll
      viewportTabIndex={0}
      className="w-full max-w-full"
    >
      <DiffHunkRows fileId={entry.id} hunks={parsed.hunks} mode={mode} wordWrap={wordWrap} />
    </ScrollArea>
  );
});
