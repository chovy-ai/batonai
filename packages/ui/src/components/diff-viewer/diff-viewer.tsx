import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';
import { CopyButton } from '../copy-button/copy-button';
import { useTextRowWindow, widestRow } from '../virtual-list/use-text-row-window';
import { type DiffLine, pairChanges, parseDiff } from './parse-diff';

const lineColor = {
  added: 'bg-success text-success-foreground',
  removed: 'bg-destructive-muted text-destructive',
  context: '',
  header: 'text-muted-foreground',
};

export const DiffViewer = memo(function DiffViewer({ patch }: { readonly patch: string }) {
  const t = useTranslator(uiMessages);
  const lines = useMemo(() => parseDiff(patch), [patch]);
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const [canSplit, setCanSplit] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const split = canSplit && mode === 'split';
  const rows = useMemo(
    () =>
      split
        ? pairChanges(lines)
        : lines.map((line) => ({ id: line.id, left: line, right: undefined })),
    [lines, split],
  );
  const { viewport, enabled, virtualizer } = useTextRowWindow<HTMLElement>(rows.length);
  const widest = useMemo(
    () =>
      enabled
        ? widestRow(rows, ({ left, right }) => `${left?.text ?? ''}${right?.text ?? ''}`)
        : undefined,
    [rows, enabled],
  );
  const visible = enabled
    ? virtualizer.getVirtualItems()
    : rows.map((_, index) => ({ index, start: 0 }));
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
    viewport.current = node;
    if (!node) {
      return;
    }
    const measure = () => {
      setCanSplit(node.offsetWidth >= 640);
      setOverflows(node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const size = new ResizeObserver(measure);
    size.observe(node);
    if (node.firstElementChild) {
      size.observe(node.firstElementChild);
    }
    return () => {
      size.disconnect();
      viewport.current = null;
    };
  });
  return (
    <section aria-label={t('diffViewerRegion')} className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1">
        <span className="text-meta text-muted-foreground">
          {t('readOnly')} ·{' '}
          <span className="sr-only">
            {t('diffViewerStats', { added: count.added, removed: count.removed })}
          </span>{' '}
          <span aria-hidden="true" className="text-success-foreground">
            +{count.added}
          </span>{' '}
          <span aria-hidden="true" className="text-destructive">
            −{count.removed}
          </span>
        </span>
        <div className="flex items-center gap-1">
          <Button
            size="xs"
            variant={split ? 'ghost' : 'selected'}
            aria-pressed={!split}
            onClick={unifiedMode}
          >
            {t('diffViewerUnified')}
          </Button>
          <Button
            size="xs"
            variant={split ? 'selected' : 'ghost'}
            aria-pressed={split}
            disabled={!canSplit}
            onClick={splitMode}
          >
            {t('diffViewerSplit')}
          </Button>
          <CopyButton size="icon-xs" label={t('copyDiff')} value={patch} />
        </div>
      </div>
      <section
        ref={mount}
        aria-label={t('diffViewerContent')}
        tabIndex={overflows ? 0 : undefined}
        className="baton-scrollbar max-h-144 overflow-auto overscroll-contain rounded-md bg-muted py-1.5 font-mono text-code leading-relaxed focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div
          className="relative min-w-max"
          style={enabled ? { height: virtualizer.getTotalSize() } : undefined}
        >
          {widest && (
            <div aria-hidden="true" className="invisible h-0 overflow-hidden">
              {diffRow(widest.left, widest.right, split)}
            </div>
          )}
          {visible.map(({ index, start }) => {
            const row = rows[index];
            return (
              row && (
                <div
                  key={row.id}
                  className={enabled ? 'absolute inset-x-0 top-0' : undefined}
                  style={enabled ? { transform: `translateY(${start}px)` } : undefined}
                >
                  {diffRow(row.left, row.right, split)}
                </div>
              )
            );
          })}
        </div>
      </section>
    </section>
  );
});

function diffRow(left: DiffLine | undefined, right: DiffLine | undefined, split: boolean) {
  if (!split) {
    return lineContent(left, 'both');
  }
  if (left?.kind === 'header') {
    return lineContent(left, 'before');
  }
  return (
    <div className="grid grid-cols-2 divide-x divide-border">
      {lineContent(left, 'before')}
      {lineContent(right, 'after')}
    </div>
  );
}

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
