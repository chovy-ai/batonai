import { useVirtualizer } from '@tanstack/react-virtual';
import { type MouseEvent, memo, useMemo, useRef } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ArrowUpRight, X } from '../../icons';
import { Button } from '../button/button';
import { measureRowHeight, observeScrollRect } from '../virtual-list/virtual-list-helpers';
import type { ComposerQuote } from './conversation-composer-types';

const estimateQuoteHeight = () => 54;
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
    gap: 4,
    initialRect: initialQuoteRect,
  });

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div
      ref={scrollRef}
      className="baton-scrollbar-slim max-h-60 overflow-y-auto overscroll-contain p-1.5"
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
              className="group absolute top-0 left-0 flex w-full min-w-0 items-start gap-2 rounded-md px-2 py-1.25 motion-safe:transition-colors hover:bg-hover"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 w-0.5 shrink-0 self-stretch rounded-full bg-muted-foreground/30 motion-safe:transition-colors group-hover:bg-foreground/45"
              />
              <div className="min-w-0 flex-1">
                {item.source && (
                  <p className="truncate text-[10.5px] leading-tight font-medium text-muted-foreground">
                    {item.source}
                  </p>
                )}
                <blockquote className="mt-0.5 line-clamp-2 break-words whitespace-pre-wrap text-[11.5px] leading-[1.24] text-foreground">
                  {item.text}
                </blockquote>
              </div>
              <div className="-mt-0.5 flex shrink-0 items-center gap-0.5 [&_button]:size-5 [&_svg]:size-3">
                {onJumpItem && (
                  <span className="inline-flex opacity-0 motion-safe:transition-opacity group-focus-within:opacity-80 group-hover:opacity-80">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('composerJumpToQuote')}
                      value={item.id}
                      onClick={onJumpItem}
                    >
                      <ArrowUpRight aria-hidden="true" />
                    </Button>
                  </span>
                )}
                {onRemoveItem && (
                  <span className="inline-flex opacity-45 motion-safe:transition-opacity group-focus-within:opacity-85 group-hover:opacity-85">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('composerRemoveQuoteItem')}
                      value={item.id}
                      onClick={onRemoveItem}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
});
