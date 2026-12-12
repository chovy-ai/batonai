import { memo } from 'react';
import { cn } from '../../lib/cn';
import { buildSplitDiffRows, type DiffViewMode, type ParsedDiffHunk } from './parse-unified-diff';

export interface DiffHunkRowsProps {
  readonly fileId: string;
  readonly hunks: readonly ParsedDiffHunk[];
  readonly mode: DiffViewMode;
  readonly wordWrap: boolean;
}

export const DiffHunkRows = memo(function DiffHunkRows({
  fileId,
  hunks,
  mode,
  wordWrap,
}: DiffHunkRowsProps) {
  const wrapClass = wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre';

  return (
    <div className={cn('bg-code-background font-mono text-xs', wordWrap ? 'min-w-0' : 'min-w-max')}>
      {hunks.map((hunk, hunkIdx) => (
        <div key={`${fileId}-hunk-${hunkIdx}`}>
          <div className="border-y border-border/40 bg-muted/50 px-3 py-0.5 text-2xs text-muted-foreground">
            {hunk.header}
          </div>
          {mode === 'unified'
            ? hunk.lines.map((line, lineIdx) => {
                const marker =
                  line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '-' : ' ';
                return (
                  <div
                    key={`${hunkIdx}-${lineIdx}`}
                    className={cn(
                      'flex px-2 leading-5',
                      line.kind === 'addition' && 'bg-diff-addition/15',
                      line.kind === 'deletion' && 'bg-diff-deletion/15',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="w-9 shrink-0 select-none pr-2 text-right text-muted-foreground tabular-nums"
                    >
                      {line.oldLine ?? ''}
                    </span>
                    <span
                      aria-hidden="true"
                      className="w-9 shrink-0 select-none pr-2 text-right text-muted-foreground tabular-nums"
                    >
                      {line.newLine ?? ''}
                    </span>
                    <span
                      className={cn(
                        'w-4 shrink-0 select-none text-center',
                        line.kind === 'addition' && 'text-diff-addition-foreground',
                        line.kind === 'deletion' && 'text-diff-deletion-foreground',
                      )}
                    >
                      {marker}
                    </span>
                    <span className={cn('min-w-0 flex-1 text-code-foreground', wrapClass)}>
                      {line.content || ' '}
                    </span>
                  </div>
                );
              })
            : buildSplitDiffRows(hunk.lines).map((row, rowIdx) => (
                <div
                  key={`${hunkIdx}-s-${rowIdx}`}
                  className="grid grid-cols-2 divide-x divide-border/40 leading-5"
                >
                  <div
                    className={cn(
                      'flex min-w-0 px-2',
                      row.left?.kind === 'deletion' && 'bg-diff-deletion/15',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="w-8 shrink-0 select-none pr-2 text-right text-muted-foreground tabular-nums"
                    >
                      {row.left?.oldLine ?? ''}
                    </span>
                    <span className={cn('min-w-0 flex-1 text-code-foreground', wrapClass)}>
                      {row.left?.content ?? ''}
                    </span>
                  </div>
                  <div
                    className={cn(
                      'flex min-w-0 px-2',
                      row.right?.kind === 'addition' && 'bg-diff-addition/15',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="w-8 shrink-0 select-none pr-2 text-right text-muted-foreground tabular-nums"
                    >
                      {row.right?.newLine ?? ''}
                    </span>
                    <span className={cn('min-w-0 flex-1 text-code-foreground', wrapClass)}>
                      {row.right?.content ?? ''}
                    </span>
                  </div>
                </div>
              ))}
        </div>
      ))}
    </div>
  );
});
