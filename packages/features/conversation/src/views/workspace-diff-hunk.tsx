import { cn } from '@batonai/ui';
import { memo } from 'react';
import { buildSessionSplitRows, type DiffHunk } from './workspace-diff-parser';

export interface WorkspaceDiffHunkProps {
  readonly fileId: string;
  readonly hunks: readonly DiffHunk[];
  readonly mode: 'unified' | 'split';
  readonly wordWrap: boolean;
}

export const WorkspaceDiffHunk = memo(function WorkspaceDiffHunk({
  fileId,
  hunks,
  mode,
  wordWrap,
}: WorkspaceDiffHunkProps) {
  const wrapClass = wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre';

  return (
    <div className="overflow-x-auto bg-code-background font-mono text-xs">
      {hunks.map((hunk, hIdx) => (
        <div key={`${fileId}-${hIdx}`}>
          <div className="border-y border-border/40 bg-muted/50 px-3 py-0.5 text-2xs text-muted-foreground">
            {hunk.header}
          </div>
          {mode === 'unified'
            ? hunk.lines.map((line, lIdx) => {
                const marker =
                  line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '-' : ' ';
                return (
                  <div
                    key={`${hIdx}-${lIdx}`}
                    className={cn(
                      'flex px-2 leading-5',
                      line.kind === 'addition' && 'bg-diff-addition/15',
                      line.kind === 'deletion' && 'bg-diff-deletion/15',
                    )}
                  >
                    <span className="w-9 shrink-0 select-none pr-2 text-right text-muted-foreground/60 tabular-nums">
                      {line.oldLine ?? ''}
                    </span>
                    <span className="w-9 shrink-0 select-none pr-2 text-right text-muted-foreground/60 tabular-nums">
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
            : buildSessionSplitRows(hunk.lines).map((row, rIdx) => (
                <div
                  key={`${hIdx}-s-${rIdx}`}
                  className="grid grid-cols-2 divide-x divide-border/40 leading-5"
                >
                  <div
                    className={cn(
                      'flex min-w-0 px-2',
                      row.left?.kind === 'deletion' && 'bg-diff-deletion/15',
                    )}
                  >
                    <span className="w-8 shrink-0 select-none pr-2 text-right text-muted-foreground/60 tabular-nums">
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
                    <span className="w-8 shrink-0 select-none pr-2 text-right text-muted-foreground/60 tabular-nums">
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
