import { memo, type ReactNode, type Ref, type UIEventHandler, useImperativeHandle } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronsDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { ScrollArea } from '../scroll-area/scroll-area';
import { conversationColumnInset } from '../shared/conversation-column';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import type { GetConversationItemAnchor } from './conversation-turn-position';
import { useConversationViewport } from './use-conversation-viewport';

export interface ConversationViewportHandle {
  scrollToItem: (id: string, focusItem?: boolean) => void;
  scrollToLatest: () => void;
}

export interface ConversationViewportProps {
  ref?: Ref<ConversationViewportHandle>;
  /** Stable presentation keys in display order. */
  itemIds: readonly string[];
  label: string;
  empty?: ReactNode;
  virtualized?: boolean;
  estimateItemHeight?: number;
  /** Optional nested visual anchor for centering and tracking a row. */
  getItemAnchor?: GetConversationItemAnchor;
  onScroll?: UIEventHandler<HTMLDivElement>;
  initialScrollTop?: number;
  /** Keeps the final queue row at the flow's bottom when the transcript is shorter than its viewport. */
  bottomItemId?: string;
  /** Call preservePosition before a disclosure changes the row height. */
  renderItem: (id: string, preservePosition: (detachFromEnd: boolean) => void) => ReactNode;
  renderNavigation?: (
    activeId: string | undefined,
    scrollToItem: (id: string, focusItem: boolean) => void,
  ) => ReactNode;
}

export const ConversationViewport = memo(function ConversationViewport({
  ref,
  itemIds,
  label,
  empty,
  virtualized = false,
  estimateItemHeight = 280,
  getItemAnchor,
  onScroll,
  initialScrollTop,
  bottomItemId,
  renderItem,
  renderNavigation,
}: ConversationViewportProps) {
  const t = useTranslator(uiMessages);
  const {
    viewportRef,
    contentRef,
    bindList,
    virtualizer,
    locatedId,
    scrolled,
    canJump,
    scrollToItem,
    handleScroll,
    preservePosition,
    scrollToLatest,
  } = useConversationViewport(
    itemIds,
    virtualized,
    estimateItemHeight,
    getItemAnchor,
    initialScrollTop,
  );
  useImperativeHandle(ref, () => ({ scrollToItem, scrollToLatest }), [
    scrollToItem,
    scrollToLatest,
  ]);
  const scroll = usePersistCallback<Parameters<UIEventHandler<HTMLDivElement>>, void>((event) => {
    handleScroll(event);
    onScroll?.(event);
  });
  const indices = virtualized
    ? virtualizer.getVirtualItems().map(({ index }) => index)
    : itemIds.map((_, index) => index);

  return (
    <TooltipProvider>
      <div
        className={cn(
          '@container relative size-full min-h-0 min-w-0',
          bottomItemId &&
            !virtualized &&
            '[&_[data-radix-scroll-area-viewport]>div]:flex! [&_[data-radix-scroll-area-viewport]>div]:min-h-full [&_[data-radix-scroll-area-viewport]>div]:flex-col',
          virtualized && '[&_[data-radix-scroll-area-viewport]]:[overflow-anchor:none]',
        )}
        data-slot="conversation-viewport"
      >
        <ScrollArea label={label} viewportRef={viewportRef} onScroll={scroll}>
          <div
            ref={contentRef}
            className={cn(
              'min-w-0 pb-4',
              bottomItemId && !virtualized && 'flex flex-1 flex-col',
              conversationColumnInset,
            )}
          >
            {itemIds.length > 0 ? (
              <ol
                key={virtualized ? 'windowed' : 'full'}
                ref={bindList}
                data-slot="conversation-viewport-list"
                data-virtualized={virtualized || undefined}
                className={cn(
                  'relative min-w-0 list-none',
                  bottomItemId && !virtualized && 'flex flex-1 flex-col',
                )}
              >
                {indices.map((index) => {
                  const id = itemIds[index];
                  return (
                    id !== undefined && (
                      <li
                        key={id}
                        ref={virtualized ? virtualizer.measureElement : undefined}
                        data-item-id={id}
                        data-index={virtualized ? index : undefined}
                        aria-posinset={virtualized ? index + 1 : undefined}
                        aria-setsize={virtualized ? itemIds.length : undefined}
                        tabIndex={-1}
                        className={cn(
                          'min-w-0 pb-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                          index === 0 ? 'pt-7' : 'pt-1.5 conversation-turn-divider',
                          !virtualized && 'relative',
                          !virtualized && id === bottomItemId && 'mt-auto',
                          virtualized && 'absolute inset-x-0 top-0',
                        )}
                      >
                        {renderItem(id, preservePosition)}
                      </li>
                    )
                  );
                })}
              </ol>
            ) : (
              empty
            )}
          </div>
        </ScrollArea>
        {scrolled && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-linear-to-b from-background to-transparent"
          />
        )}
        {renderNavigation?.(locatedId, scrollToItem)}
        {canJump && (
          <div
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-2 flex justify-center',
              conversationColumnInset,
            )}
          >
            <div className="pointer-events-auto rounded-full shadow-menu [&>button]:rounded-full">
              <Button
                size="icon-sm"
                variant="outline"
                aria-label={t('conversationScrollToLatest')}
                onClick={scrollToLatest}
              >
                <ChevronsDown aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
});
