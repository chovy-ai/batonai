import { useVirtualizer } from '@tanstack/react-virtual';
import {
  type MouseEvent,
  memo,
  type RefObject,
  type SyntheticEvent,
  useLayoutEffect,
  useMemo,
} from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface ConversationLocatorItem {
  id: string;
  summary: string;
  /** Optional secondary preview line (e.g. assistant reply excerpt or timestamp). */
  detail?: string;
  timestamp?: string;
  running?: boolean;
}

const markerHeight = () => 16;
const previewHeight = () => 28;
const detailedPreviewHeight = () => 56;

export const ConversationNavigatorList = memo(function ConversationNavigatorList({
  kind,
  items,
  activeId,
  anchorId,
  previewId,
  viewportRef,
  onPreview,
  onSelect,
}: {
  kind: 'rail' | 'preview';
  items: readonly ConversationLocatorItem[];
  activeId?: string;
  anchorId?: string;
  previewId?: string;
  viewportRef: RefObject<HTMLDivElement | null>;
  onPreview: (event: SyntheticEvent<HTMLButtonElement>) => void;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const t = useTranslator(uiMessages);
  const rail = kind === 'rail';
  const hasDetail = !rail && items.some((item) => item.detail !== undefined);
  const scrollMargin = rail ? 0 : 16;
  const virtualized = items.length > (rail ? 200 : 20);
  const getScrollElement = useMemo(() => () => viewportRef.current, [viewportRef]);
  const getItemKey = useMemo(() => (index: number) => items[index]?.id ?? index, [items]);
  const virtualizer = useVirtualizer({
    enabled: virtualized,
    count: items.length,
    getScrollElement,
    getItemKey,
    estimateSize: rail ? markerHeight : hasDetail ? detailedPreviewHeight : previewHeight,
    scrollMargin,
    scrollPaddingStart: scrollMargin,
    scrollPaddingEnd: scrollMargin,
    gap: rail ? 0 : 2,
    overscan: rail ? 4 : 8,
  });
  const anchorIndex = items.findIndex(({ id }) => id === anchorId);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || anchorIndex < 0) {
      return;
    }
    if (virtualized) {
      virtualizer.scrollToIndex(anchorIndex, { align: 'auto' });
      return;
    }
    const button = viewport.querySelectorAll('button').item(anchorIndex);
    if (button) {
      const { top, bottom } = button.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      viewport.scrollTop += Math.min(0, top - bounds.top) + Math.max(0, bottom - bounds.bottom);
    }
  }, [anchorIndex, viewportRef, virtualized, virtualizer]);

  const rows = virtualized
    ? virtualizer.getVirtualItems()
    : items.map((_, index) => ({ index, start: 0 }));
  const rowClass = cn(
    'grid min-w-0',
    rail
      ? 'group/marker relative h-4 justify-items-end [&>button]:h-4 [&>button]:w-7 [&>button]:justify-end [&>button]:px-1.5 [&>button]:hover:bg-transparent'
      : hasDetail
        ? '[&>button]:h-auto [&>button]:min-h-14 [&>button]:justify-start [&>button]:px-1.5 [&>button]:py-0 [&>button]:text-muted-foreground [&>button[data-previewed]]:text-foreground'
        : '[&>button]:h-7 [&>button]:justify-start [&>button]:px-2 [&>button]:text-caption [&>button]:text-muted-foreground [&>button[data-previewed]]:text-foreground',
    virtualized && 'absolute inset-x-0 top-0',
  );
  const size = rail ? 'icon' : 'sm';
  return (
    <div
      ref={viewportRef}
      data-slot={rail ? 'conversation-turn-rail' : 'conversation-turn-preview'}
      data-virtualized={virtualized || undefined}
      className={
        rail
          ? 'pointer-events-auto max-h-full w-9 overflow-y-auto overscroll-contain [scrollbar-width:none]'
          : 'baton-scrollbar pointer-events-auto absolute end-8 top-[calc(50%+7px)] max-h-[calc(100%-2rem)] w-77 max-w-[calc(100%-2.5rem)] -translate-y-1/2 overflow-y-auto overscroll-contain rounded-(--baton-radius-compact-message) bg-popover p-2 text-popover-foreground shadow-menu forced-colors:border forced-colors:border-border'
      }
    >
      <ol
        aria-label={rail ? t('conversationTurnMarker') : t('conversationTurnPreview')}
        className={cn('relative grid list-none', rail ? 'justify-items-center' : 'gap-0.5')}
        style={virtualized ? { height: virtualizer.getTotalSize() } : undefined}
      >
        {rows.map(({ index, start }) => {
          const item = items[index];
          if (!item) {
            return null;
          }
          const { id, summary, detail, timestamp, running } = item;
          const active = id === activeId;
          const position = virtualized
            ? {
                'aria-posinset': index + 1,
                'aria-setsize': items.length,
                style: { transform: `translateY(${start - scrollMargin}px)` },
              }
            : undefined;
          return (
            <li
              key={id}
              {...position}
              className={rowClass}
              data-connected={(rail && index < items.length - 1) || undefined}
            >
              <Button
                variant="ghost"
                size={size}
                aria-label={rail ? summary : undefined}
                aria-current={active ? 'true' : undefined}
                data-locate-turn={id}
                data-previewed={(!rail && id === previewId) || undefined}
                onFocus={onPreview}
                onMouseEnter={onPreview}
                onClick={onSelect}
              >
                {rail ? (
                  <span
                    aria-hidden="true"
                    data-slot="conversation-turn-dot"
                    className={cn(
                      'h-0.5 w-3 shrink-0 rounded-full bg-muted-foreground/35 motion-safe:transition-all group-focus-within/marker:w-4 group-focus-within/marker:bg-foreground group-hover/marker:w-4 group-hover/marker:bg-foreground',
                      running && 'bg-info-foreground',
                      active && !running && 'h-[2.6px] w-4 bg-foreground',
                    )}
                  />
                ) : detail ? (
                  <span className="grid min-w-0 question-heading-baseline flex-1 text-start">
                    <span className="truncate text-label/5 font-semibold">{summary}</span>
                    <span className="truncate question-key-baseline text-caption/5 font-normal text-muted-foreground">
                      {detail}
                    </span>
                    {timestamp && (
                      <span className="translate-y-[1.5px] font-mono text-stream-timestamp/4 font-normal text-muted-foreground">
                        {timestamp}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="min-w-0 truncate text-start text-caption">{summary}</span>
                )}
              </Button>
            </li>
          );
        })}
      </ol>
    </div>
  );
});
