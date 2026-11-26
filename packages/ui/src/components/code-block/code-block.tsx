import { memo, useLayoutEffect, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CopyButton } from '../copy-button/copy-button';
import { useTextRowWindow, widestRow } from '../virtual-list/use-text-row-window';

interface CodeBlockProps {
  code: string;
  language?: string;
  title?: string;
  highlightLine?: number;
  appearance?: 'card' | 'log' | 'frameless';
}

export const CodeBlock = memo(function CodeBlock({
  code,
  language,
  title,
  highlightLine,
  appearance = 'card',
}: CodeBlockProps) {
  const t = useTranslator(uiMessages);
  const highlighted = usePersistCallback((node: HTMLSpanElement | null) => {
    node?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });
  const lines = useMemo(() => code.split('\n'), [code]);
  const { viewport, enabled, rowHeight, virtualizer } = useTextRowWindow<HTMLPreElement>(
    lines.length,
    appearance,
  );
  const showNumbers = highlightLine !== undefined;
  const widest = useMemo(
    () => (enabled ? widestRow(lines, (line) => line) : undefined),
    [lines, enabled],
  );
  const visible = enabled
    ? virtualizer.getVirtualItems()
    : lines.map((_, index) => ({ index, start: 0 }));
  useLayoutEffect(() => {
    if (
      enabled &&
      rowHeight > 0 &&
      highlightLine !== undefined &&
      highlightLine >= 1 &&
      highlightLine <= lines.length
    ) {
      virtualizer.scrollToIndex(highlightLine - 1, { align: 'center' });
    }
  }, [enabled, highlightLine, lines, rowHeight, virtualizer]);
  const [overflows, setOverflows] = useState(false);
  const mount = usePersistCallback((viewport: HTMLPreElement | null) => {
    const content = viewport?.firstElementChild;
    if (!viewport || !content) {
      return;
    }
    const measure = () =>
      setOverflows(
        viewport.scrollWidth > viewport.clientWidth ||
          viewport.scrollHeight > viewport.clientHeight,
      );
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  });
  const bindViewport = usePersistCallback((node: HTMLPreElement | null) => {
    viewport.current = node;
    const cleanup = mount(node);
    return () => {
      cleanup?.();
      viewport.current = null;
    };
  });
  const label = title ?? language ?? t('codeFallbackLabel');
  const scrollRegion = overflows
    ? { role: 'region', 'aria-label': t('codeRegionLabel', { label }), tabIndex: 0 }
    : undefined;
  const log = appearance === 'log';
  const frameless = appearance === 'frameless';
  const rowLayout = showNumbers ? 'flex min-w-max gap-3' : 'block';

  return (
    <section
      data-slot="code-block"
      aria-label={label}
      className={
        log || frameless
          ? 'min-w-0'
          : 'min-w-0 overflow-hidden rounded-lg bg-code ring-shadow-divider forced-colors:border forced-colors:border-divider'
      }
    >
      <header
        className={
          log
            ? 'flex items-center justify-between gap-3 px-2'
            : frameless
              ? 'flex items-center justify-between gap-3 border-b border-divider py-0.5'
              : 'flex items-center justify-between gap-3 border-b border-divider px-3 py-0.5'
        }
      >
        <span
          className={
            frameless
              ? 'truncate font-mono text-micro text-muted-foreground'
              : 'truncate font-mono text-meta text-muted-foreground'
          }
        >
          {label}
        </span>
        <CopyButton value={code} label={t('copyCode')} size="icon-xs" />
      </header>
      <pre
        ref={bindViewport}
        {...scrollRegion}
        className={`baton-scrollbar font-mono text-code focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${log ? 'rounded-md bg-code px-2 py-1.5 leading-relaxed' : frameless ? 'bg-transparent py-1.5 leading-snug' : 'bg-code px-3 py-2'} ${showNumbers || enabled ? 'max-h-144 overflow-auto overscroll-contain' : 'overflow-x-auto overscroll-x-contain'}`}
      >
        <code
          className="relative block min-w-max"
          style={enabled ? { height: virtualizer.getTotalSize() } : undefined}
        >
          {enabled && (
            <span
              aria-hidden="true"
              className={`invisible block h-0 overflow-hidden ${showNumbers ? 'ps-14' : ''}`}
            >
              {widest}
            </span>
          )}
          {showNumbers || enabled
            ? visible.map(({ index, start }) => (
                <span
                  key={index}
                  ref={!enabled && index + 1 === highlightLine ? highlighted : undefined}
                  aria-current={index + 1 === highlightLine ? 'location' : undefined}
                  className={`${rowLayout} ${index + 1 === highlightLine ? 'bg-selection' : ''} ${enabled ? 'absolute inset-x-0 top-0' : ''}`}
                  style={enabled ? { transform: `translateY(${start}px)` } : undefined}
                >
                  {showNumbers && (
                    <span
                      aria-hidden="true"
                      className="w-11 shrink-0 select-none text-right text-muted-foreground"
                    >
                      {index + 1}
                    </span>
                  )}
                  <span>{lines[index] || ' '}</span>
                </span>
              ))
            : code}
        </code>
      </pre>
    </section>
  );
});
