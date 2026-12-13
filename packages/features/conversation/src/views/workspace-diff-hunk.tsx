import { cn } from '@batonai/ui';
import { memo, type ReactNode } from 'react';
import { buildSessionSplitRows, type DiffHunk, type DiffLine } from './workspace-diff-parser';

export interface WorkspaceDiffHunkProps {
  readonly fileId: string;
  readonly hunks: readonly DiffHunk[];
  readonly mode: 'unified' | 'split';
  readonly wordWrap: boolean;
}

function renderSplitCell(
  line: DiffLine | undefined,
  side: 'left' | 'right',
  wrapClass: string,
): ReactNode {
  const isDel = side === 'left' && line?.kind === 'deletion';
  const isAdd = side === 'right' && line?.kind === 'addition';
  const lineNumber = side === 'left' ? line?.oldLine : line?.newLine;
  const marker = isDel ? '-' : isAdd ? '+' : ' ';
  return (
    <div
      className={cn(
        'flex min-w-0 overflow-hidden border-l-2 px-2',
        isDel && 'border-diff-deletion bg-diff-deletion/12',
        isAdd && 'border-diff-addition bg-diff-addition/12',
        !isDel && !isAdd && 'border-transparent',
      )}
    >
      <span className="w-7 shrink-0 select-none pr-1.5 text-right text-muted-foreground tabular-nums">
        {lineNumber ?? ''}
      </span>
      <span
        className={cn(
          'w-3.5 shrink-0 select-none text-center',
          isDel && 'text-diff-deletion-foreground',
          isAdd && 'text-diff-addition-foreground',
        )}
      >
        {marker}
      </span>
      <span className={cn('min-w-0 flex-1 overflow-hidden text-foreground', wrapClass)}>
        {line?.content ?? ''}
      </span>
    </div>
  );
}

export const WorkspaceDiffHunk = memo(function WorkspaceDiffHunk({
  fileId,
  hunks,
  mode,
  wordWrap,
}: WorkspaceDiffHunkProps) {
  const wrapClass = wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre';

  return (
    <div className="overflow-x-auto bg-background font-mono text-xs">
      {hunks.map((hunk, hIdx) => (
        <div key={`${fileId}-${hIdx}`}>
          <div className="flex h-6 items-center border-y border-border/40 bg-diff-separator px-3 text-2xs text-diff-separator-foreground">
            <span className="truncate">{hunk.header}</span>
          </div>
          {mode === 'unified'
            ? hunk.lines.map((line, lIdx) => {
                const marker =
                  line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '-' : ' ';
                return (
                  <div
                    key={`${hIdx}-${lIdx}`}
                    className={cn(
                      'flex border-l-2 px-2 leading-5',
                      line.kind === 'addition' && 'border-diff-addition bg-diff-addition/12',
                      line.kind === 'deletion' && 'border-diff-deletion bg-diff-deletion/12',
                      line.kind === 'context' && 'border-transparent',
                    )}
                  >
                    <span className="w-9 shrink-0 select-none pr-2 text-right text-muted-foreground tabular-nums">
                      {line.oldLine ?? ''}
                    </span>
                    <span className="w-9 shrink-0 select-none pr-2 text-right text-muted-foreground tabular-nums">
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
                    <span className={cn('min-w-0 flex-1 text-foreground', wrapClass)}>
                      {line.content || ' '}
                    </span>
                  </div>
                );
              })
            : buildSessionSplitRows(hunk.lines).map((row, rIdx) => (
                <div
                  key={`${hIdx}-s-${rIdx}`}
                  className="grid w-full grid-cols-2 divide-x divide-border/50 leading-5"
                >
                  {renderSplitCell(row.left, 'left', wrapClass)}
                  {renderSplitCell(row.right, 'right', wrapClass)}
                </div>
              ))}
        </div>
      ))}
    </div>
  );
});
