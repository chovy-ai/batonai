import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import {
  buildSplitDiffRows,
  type DiffViewMode,
  type ParsedDiffHunk,
  type ParsedDiffLine,
} from './parse-unified-diff';

export interface DiffHunkRowsProps {
  readonly fileId: string;
  readonly hunks: readonly ParsedDiffHunk[];
  readonly mode: DiffViewMode;
  readonly wordWrap: boolean;
}

function renderSplitCell(
  line: ParsedDiffLine | undefined,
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
      <span
        aria-hidden="true"
        className="w-7 shrink-0 select-none pr-1.5 text-right text-muted-foreground tabular-nums"
      >
        {lineNumber ?? ''}
      </span>
      <span
        aria-hidden="true"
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

export const DiffHunkRows = memo(function DiffHunkRows({
  fileId,
  hunks,
  mode,
  wordWrap,
}: DiffHunkRowsProps) {
  const wrapClass = wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre';
  const containerWidth = mode === 'split' || wordWrap ? 'w-full min-w-0' : 'min-w-max';

  return (
    <div className={cn('bg-background font-mono text-xs', containerWidth)}>
      {hunks.map((hunk, hunkIdx) => (
        <div key={`${fileId}-hunk-${hunkIdx}`}>
          <div className="flex h-6 items-center border-y border-border/40 bg-diff-separator px-3 text-2xs text-diff-separator-foreground">
            <span className="truncate">{hunk.header}</span>
          </div>
          {mode === 'unified'
            ? hunk.lines.map((line, lineIdx) => {
                const marker =
                  line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '-' : ' ';
                return (
                  <div
                    key={`${hunkIdx}-${lineIdx}`}
                    className={cn(
                      'flex border-l-2 px-2 leading-5',
                      line.kind === 'addition' && 'border-diff-addition bg-diff-addition/12',
                      line.kind === 'deletion' && 'border-diff-deletion bg-diff-deletion/12',
                      line.kind === 'context' && 'border-transparent',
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
                    <span className={cn('min-w-0 flex-1 text-foreground', wrapClass)}>
                      {line.content || ' '}
                    </span>
                  </div>
                );
              })
            : buildSplitDiffRows(hunk.lines).map((row, rowIdx) => (
                <div
                  key={`${hunkIdx}-s-${rowIdx}`}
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
