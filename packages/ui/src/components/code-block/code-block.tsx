import { memo, useLayoutEffect, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { FileCode } from '../../icons';
import { CopyButton } from '../copy-button/copy-button';
import { useTextRowWindow, widestRow } from '../virtual-list/use-text-row-window';
import { CodeBlockRow } from './code-block-row';
import { codeViewportStyle } from './code-block-styles';

interface CodeBlockProps {
  code: string;
  language?: string;
  title?: string;
  highlightLine?: number;
  startLine?: number;
  appearance?: 'card' | 'log' | 'frameless';
}

export const CodeBlock = memo(function CodeBlock({
  code,
  language,
  title,
  highlightLine,
  startLine,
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
  const firstLine = startLine ?? 1;
  const highlightedIndex = highlightLine === undefined ? undefined : highlightLine - firstLine;
  const showNumbers = highlightLine !== undefined || startLine !== undefined;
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
      highlightedIndex !== undefined &&
      highlightedIndex >= 0 &&
      highlightedIndex < lines.length
    ) {
      virtualizer.scrollToIndex(highlightedIndex, { align: 'center' });
    }
  }, [enabled, highlightedIndex, lines, rowHeight, virtualizer]);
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

  return (
    <section
      data-slot="code-block"
      aria-label={label}
      className={
        log
          ? 'min-w-0'
          : 'min-w-0 overflow-hidden rounded-lg bg-code ring-shadow-divider forced-colors:border forced-colors:border-divider'
      }
    >
      <header
        className={
          log
            ? 'flex items-center justify-between gap-3 px-2'
            : frameless
              ? 'flex min-h-7.5 items-center justify-between gap-3 bg-code-header px-3 py-0.5 ring-shadow-divider [&_button]:size-3.5 [&_button_svg]:size-3.5 [&_button]:text-muted-foreground'
              : 'flex items-center justify-between gap-3 ring-shadow-divider-bottom px-3 py-0.5'
        }
      >
        <span
          className={
            frameless
              ? 'flex min-w-0 items-center gap-1.75 truncate font-mono text-caption text-muted-foreground'
              : 'truncate font-mono text-meta text-muted-foreground'
          }
        >
          {frameless && title && <FileCode size={14} className="shrink-0" aria-hidden="true" />}
          <span className="truncate">{title && language ? `${language} · ${title}` : label}</span>
        </span>
        <CopyButton value={code} label={t('copyCode')} size="icon-xs" />
      </header>
      <pre
        ref={bindViewport}
        {...scrollRegion}
        className={codeViewportStyle(appearance, showNumbers, enabled)}
      >
        <code
          className="relative block min-w-max font-mono"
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
                <CodeBlockRow
                  key={index}
                  line={lines[index] ?? ''}
                  number={index + firstLine}
                  active={index === highlightedIndex}
                  numbered={showNumbers}
                  frameless={frameless}
                  offset={enabled ? start : undefined}
                  highlightRef={!enabled && index === highlightedIndex ? highlighted : undefined}
                />
              ))
            : code}
        </code>
      </pre>
    </section>
  );
});
