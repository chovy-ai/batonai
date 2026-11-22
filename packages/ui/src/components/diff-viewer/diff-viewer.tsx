import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from '../button/button';
import { CopyButton } from '../copy-button/copy-button';
import { type DiffLine, pairChanges, parseDiff } from './parse-diff';

const lineColor = {
  added: 'bg-success text-success-foreground',
  removed: 'bg-destructive-muted text-destructive',
  context: 'bg-background',
  header: 'bg-muted text-muted-foreground',
};

export const DiffViewer = memo(function DiffViewer({ patch }: { readonly patch: string }) {
  const lines = useMemo(() => parseDiff(patch), [patch]);
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const [canSplit, setCanSplit] = useState(false);
  const split = canSplit && mode === 'split';
  const rows = useMemo(() => (split ? pairChanges(lines) : []), [lines, split]);
  const count = useMemo(
    () => ({
      added: lines.filter(({ kind }) => kind === 'added').length,
      removed: lines.filter(({ kind }) => kind === 'removed').length,
    }),
    [lines],
  );
  const unifiedMode = usePersistCallback(() => setMode('unified'));
  const splitMode = usePersistCallback(() => setMode('split'));
  const mount = usePersistCallback((node: HTMLElement | null) => {
    if (!node || typeof ResizeObserver === 'undefined') {
      return;
    }
    const size = new ResizeObserver(([entry]) => {
      if (entry) {
        setCanSplit(entry.contentRect.width >= 640);
      }
    });
    size.observe(node);
    return () => size.disconnect();
  });
  return (
    <section
      ref={mount}
      aria-label="查看差异"
      className="min-w-0 overflow-hidden rounded-md border border-border"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-2 py-1">
        <span className="text-caption text-muted-foreground">
          只读 ·{' '}
          <span className="sr-only">
            增加 {count.added} 行，删除 {count.removed} 行
          </span>{' '}
          <span aria-hidden="true" className="text-success-foreground">
            +{count.added}
          </span>{' '}
          <span aria-hidden="true" className="text-destructive">
            −{count.removed}
          </span>
        </span>
        <div className="flex items-center gap-1">
          <Button size="xs" variant="ghost" aria-pressed={!split} onClick={unifiedMode}>
            统一
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-pressed={split}
            disabled={!canSplit}
            onClick={splitMode}
          >
            并排
          </Button>
          <CopyButton size="icon-xs" label="复制差异" value={patch} />
        </div>
      </div>
      <div className="baton-scrollbar max-h-144 overflow-auto overscroll-contain bg-background font-mono text-caption">
        <div className="min-w-max">
          {split
            ? rows.map(({ id, left, right }) => (
                <div
                  key={id}
                  className={
                    left?.kind === 'header' ? '' : 'grid grid-cols-2 divide-x divide-border'
                  }
                >
                  {lineContent(left, 'before')}
                  {left?.kind !== 'header' && lineContent(right, 'after')}
                </div>
              ))
            : lines.map((line) => <div key={line.id}>{lineContent(line, 'both')}</div>)}
        </div>
      </div>
    </section>
  );
});

function lineContent(line: DiffLine | undefined, side: 'before' | 'after' | 'both') {
  return (
    <div className={`flex min-h-5 items-start gap-1 ${lineColor[line?.kind ?? 'header']}`}>
      {side !== 'after' && (
        <span aria-hidden="true" className="w-10 shrink-0 pr-1 text-right text-muted-foreground">
          {line?.before}
        </span>
      )}
      {side !== 'before' && (
        <span aria-hidden="true" className="w-10 shrink-0 pr-1 text-right text-muted-foreground">
          {line?.after}
        </span>
      )}
      <code className="whitespace-pre px-1">{line?.text || ' '}</code>
    </div>
  );
}
