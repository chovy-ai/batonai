import { memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';
import { CopyButton } from '../copy-button/copy-button';
import { useTextRowWindow, widestRow } from '../virtual-list/use-text-row-window';
import { renderDiffRow } from './diff-viewer-row';
import { pairChanges, parseDiff } from './parse-diff';

export interface DiffViewerProps {
  readonly patch: string;
  readonly density?: 'default' | 'compact' | 'inline';
  readonly footer?: ReactNode;
  /** Summary of the full patch when an inline preview is truncated. */
  readonly headerMeta?: ReactNode;
}

export const DiffViewer = memo(function DiffViewer({
  patch,
  density = 'default',
  footer,
  headerMeta,
}: DiffViewerProps) {
  const compact = density !== 'default';
  const inline = density === 'inline';
  const t = useTranslator(uiMessages);
  const lines = useMemo(() => parseDiff(patch), [patch]);
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const [canSplit, setCanSplit] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const split = !compact && canSplit && mode === 'split';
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
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1">
          <span className="text-meta text-muted-foreground">
            {t('readOnly')} ·{' '}
            <span className="sr-only">
              {t('diffViewerStats', { added: count.added, removed: count.removed })}
            </span>{' '}
            <span aria-hidden="true" className="text-diff-add-foreground">
              +{count.added}
            </span>{' '}
            <span aria-hidden="true" className="text-diff-del-foreground">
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
      )}
      <div className="overflow-hidden rounded-(--baton-radius-compact-message) bg-code ring-shadow-control forced-colors:border forced-colors:border-border">
        <section
          ref={mount}
          aria-label={t('diffViewerContent')}
          tabIndex={overflows ? 0 : undefined}
          className={
            inline
              ? 'baton-scrollbar max-h-56 overflow-auto overscroll-contain font-mono text-label leading-5.5'
              : compact
                ? 'baton-scrollbar min-h-61.5 max-h-144 overflow-auto overscroll-contain pt-3 font-mono text-stream-timestamp leading-6 focus-visible:ring-shadow-accent'
                : 'baton-scrollbar max-h-144 overflow-auto overscroll-contain py-1.5 font-mono text-code leading-relaxed focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'
          }
        >
          <div
            className={
              inline
                ? 'relative min-w-max [&>div:last-child>[data-kind=context]]:min-h-7.75 [&>div:last-child>[data-kind=context]>code]:-translate-y-0.5 [&>div:last-child>[data-kind=context]>span:first-child]:-translate-y-px'
                : 'relative min-w-max'
            }
            style={enabled ? { height: virtualizer.getTotalSize() } : undefined}
          >
            {widest && (
              <div aria-hidden="true" className="invisible h-0 overflow-hidden">
                {renderDiffRow(widest.left, widest.right, split, compact, inline, headerMeta)}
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
                    {renderDiffRow(row.left, row.right, split, compact, inline, headerMeta)}
                  </div>
                )
              );
            })}
          </div>
        </section>
        {footer && (
          <div
            className={
              inline
                ? 'flex h-8.25 items-center px-3 ring-shadow-divider text-caption'
                : compact
                  ? 'flex h-11.5 items-center px-3 ring-shadow-divider-top [&>div]:w-full'
                  : 'border-t border-divider px-2.5 py-1.5'
            }
          >
            {footer}
          </div>
        )}
      </div>
    </section>
  );
});
