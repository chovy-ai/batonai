import { useVirtualizer } from '@tanstack/react-virtual';
import { type MouseEvent, memo, useMemo, useRef } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ArrowUpRight, X } from '../../icons';
import { Button } from '../button/button';
import { measureRowHeight, observeScrollRect } from '../virtual-list/virtual-list-helpers';
import type { ComposerQuote } from './conversation-composer-types';

const estimateQuoteHeight = () => 56;
const initialQuoteRect = { width: 320, height: 240 };

export interface ComposerQuoteListProps {
  readonly items: readonly ComposerQuote[];
  readonly onRemoveItem?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onJumpItem?: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const ComposerQuoteList = memo(function ComposerQuoteList({
  items,
  onRemoveItem,
  onJumpItem,
}: ComposerQuoteListProps) {
  const t = useTranslator(uiMessages);
  const scrollRef = useRef<HTMLDivElement>(null);
  const getScrollElement = useMemo(() => () => scrollRef.current, []);
  const getItemKey = useMemo(() => (index: number) => items[index]?.id ?? index, [items]);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement,
    estimateSize: estimateQuoteHeight,
    getItemKey,
    measureElement: measureRowHeight,
    observeElementRect: observeScrollRect,
    overscan: 5,
    gap: 2,
    initialRect: initialQuoteRect,
  });

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div
      ref={scrollRef}
      className="baton-scrollbar-slim max-h-60 overflow-y-auto overscroll-contain p-1"
    >
      <ul
        aria-label={t('composerQuotedSnippets')}
        style={{ height: virtualizer.getTotalSize() }}
        className="relative m-0 w-full list-none p-0"
      >
        {virtualItems.map((row) => {
          const item = items[row.index];
          if (!item) {
            return null;
          }
          return (
            <li
              key={row.key}
              data-index={row.index}
              ref={virtualizer.measureElement}
              style={{ transform: `translateY(${row.start}px)` }}
              className="group absolute top-0 left-0 flex w-full min-w-0 items-start gap-2 rounded-lg px-2 py-1 motion-safe:transition-colors hover:bg-hover"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 w-0.5 shrink-0 self-stretch rounded-full bg-muted-foreground/30 motion-safe:transition-colors group-hover:bg-foreground/45"
              />
              <div className="min-w-0 flex-1">
                {item.source && (
                  <p className="truncate text-micro font-medium text-muted-foreground">
                    {item.source}
                  </p>
                )}
                <blockquote className="line-clamp-2 break-words whitespace-pre-wrap text-caption text-foreground">
                  {item.text}
                </blockquote>
              </div>
              <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                {onJumpItem && (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('composerJumpToQuote')}
                    value={item.id}
                    onClick={onJumpItem}
                  >
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
                {onRemoveItem && (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('composerRemoveQuoteItem')}
                    value={item.id}
                    onClick={onRemoveItem}
                  >
                    <X aria-hidden="true" />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
});
