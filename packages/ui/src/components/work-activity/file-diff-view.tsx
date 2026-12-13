import { memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowRight, ExternalLink, SquarePen } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { parseUnifiedDiff } from '../workspace-diff/parse-unified-diff';

export interface FileDiffViewProps {
  readonly path: string;
  readonly kind: 'add' | 'delete' | 'update' | 'move';
  readonly movePath?: string;
  readonly diff?: string;
  readonly incomplete?: boolean;
  readonly index?: number;
  readonly loadFullDiffLabel?: string;
  readonly openDiffLabel?: string;
  readonly onLoadChangeDiff?: (index: number) => void;
  readonly onOpenDiff?: (path: string) => void;
}

export const FileDiffView = memo(function FileDiffView({
  path,
  kind,
  movePath,
  diff,
  incomplete = false,
  index = 0,
  loadFullDiffLabel = 'Load full diff',
  openDiffLabel = 'Open diff',
  onLoadChangeDiff,
  onOpenDiff,
}: FileDiffViewProps) {
  const parsed = useMemo(() => (diff ? parseUnifiedDiff(diff) : undefined), [diff]);

  const handleLoadDiff = usePersistCallback(() => {
    onLoadChangeDiff?.(index);
  });

  const handleOpenDiff = usePersistCallback(() => {
    onOpenDiff?.(movePath ?? path);
  });

  return (
    <div
      data-slot="file-diff-view"
      className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border/70 bg-background"
    >
      <div className="flex min-w-0 items-center justify-between gap-2 border-b border-border/60 bg-background px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5 font-mono text-2xs">
          <SquarePen className="size-3 shrink-0 text-icon-muted" aria-hidden />
          <span
            className={cn(
              'shrink-0 uppercase',
              kind === 'add'
                ? 'text-diff-addition-foreground'
                : kind === 'delete'
                  ? 'text-diff-deletion-foreground'
                  : 'text-diff-modified-icon',
            )}
          >
            {kind}
          </span>
          {kind === 'move' && movePath ? (
            <span className="inline-flex min-w-0 items-center gap-1 text-foreground">
              <span className="truncate text-muted-foreground">{path}</span>
              <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">{movePath}</span>
            </span>
          ) : (
            <span className="truncate text-foreground">{path}</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {parsed && (parsed.additions > 0 || parsed.deletions > 0) ? (
            <span className="flex items-center gap-1 font-mono text-2xs tabular-nums">
              {parsed.additions > 0 ? (
                <span className="text-diff-addition-foreground">{`+${parsed.additions}`}</span>
              ) : null}
              {parsed.deletions > 0 ? (
                <span className="text-diff-deletion-foreground">{`-${parsed.deletions}`}</span>
              ) : null}
            </span>
          ) : null}
          {onOpenDiff ? (
            <Button
              variant="ghost-muted"
              size="xs"
              onClick={handleOpenDiff}
              className="h-5 gap-1 px-1.5 text-2xs"
            >
              <span>{openDiffLabel}</span>
              <ExternalLink className="size-2.5" aria-hidden />
            </Button>
          ) : null}
        </div>
      </div>

      {parsed && parsed.hunks.length > 0 ? (
        <div className="max-h-56 overflow-auto font-mono text-2xs leading-5">
          <div className="min-w-max">
            {parsed.hunks.map((hunk, hunkIdx) => (
              <div key={`${hunkIdx}:${hunk.header}`}>
                <div className="bg-diff-separator px-2.5 py-0.5 text-diff-separator-foreground">
                  {hunk.header}
                </div>
                {hunk.lines.map((line, lineIdx) => (
                  <div
                    key={`${hunkIdx}:${lineIdx}:${line.oldLine ?? ''}:${line.newLine ?? ''}`}
                    className={cn(
                      'flex min-w-max items-baseline px-1.5',
                      line.kind === 'addition' &&
                        'bg-diff-addition/12 text-diff-addition-foreground',
                      line.kind === 'deletion' &&
                        'bg-diff-deletion/12 text-diff-deletion-foreground',
                      line.kind === 'context' && 'text-muted-foreground',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="w-8 shrink-0 pr-1.5 text-right text-muted-foreground tabular-nums select-none"
                    >
                      {line.oldLine ?? ''}
                    </span>
                    <span
                      aria-hidden="true"
                      className="w-8 shrink-0 pr-2 text-right text-muted-foreground tabular-nums select-none"
                    >
                      {line.newLine ?? ''}
                    </span>
                    <span className="w-3 shrink-0 select-none">
                      {line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '-' : ' '}
                    </span>
                    <span className="whitespace-pre pr-3">{line.content}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {(incomplete || !diff) && onLoadChangeDiff ? (
        <div className="flex items-center justify-between border-t border-border/50 px-2.5 py-1.5">
          <Button variant="outline" size="xs" onClick={handleLoadDiff} className="h-6 text-2xs">
            {loadFullDiffLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
});
