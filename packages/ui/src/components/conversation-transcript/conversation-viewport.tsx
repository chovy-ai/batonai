import { type MouseEvent, memo, type UIEventHandler, useImperativeHandle } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { ScrollArea } from '../scroll-area/scroll-area';
import { conversationColumnInset } from '../shared/conversation-column';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import type { ConversationViewportProps } from './conversation-viewport-types';
import { conversationListStartInset, useConversationViewport } from './use-conversation-viewport';

export type { ConversationViewportPosition } from './conversation-turn-position';
export type {
  ConversationViewportHandle,
  ConversationViewportProps,
} from './conversation-viewport-types';

export const ConversationViewport = memo(function ConversationViewport({
  ref,
  itemIds,
  label,
  empty,
  virtualized = false,
  estimateItemHeight = 280,
  getItemAnchor,
  onScroll,
  initialPosition,
  onPositionChange,
  onJumpToLatest,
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
    handleWheel,
    handleKeyDown,
    preservePosition,
    scrollToLatest,
  } = useConversationViewport(
    itemIds,
    virtualized,
    estimateItemHeight,
    getItemAnchor,
    initialPosition,
    onPositionChange,
  );
  useImperativeHandle(ref, () => ({ scrollToItem, scrollToLatest, preservePosition }), [
    preservePosition,
    scrollToItem,
    scrollToLatest,
  ]);
  const jumpToLatest = usePersistCallback(() => (onJumpToLatest ?? scrollToLatest)());
  const scroll = usePersistCallback<Parameters<UIEventHandler<HTMLDivElement>>, void>((event) => {
    handleScroll(event);
    onScroll?.(event);
  });
  const onToolDisclosure = usePersistCallback((event: MouseEvent<HTMLOListElement>) => {
    const trigger =
      event.target instanceof Element ? event.target.closest('button[aria-expanded]') : null;
    if (
      trigger?.closest(
        '[data-slot="conversation-tool-details"],[data-slot="conversation-tool-group"],[data-slot="conversation-file-change-entry"]',
      )
    ) {
      preservePosition(true, trigger);
    }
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
          '[&_[data-radix-scroll-area-viewport]]:[overflow-anchor:none]',
        )}
        data-slot="conversation-viewport"
      >
        <ScrollArea
          label={label}
          viewportRef={viewportRef}
          onScroll={scroll}
          onWheel={handleWheel}
          onKeyDown={handleKeyDown}
        >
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
                onClickCapture={onToolDisclosure}
                style={virtualized ? undefined : { paddingBlockStart: conversationListStartInset }}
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
                          'min-w-0 pt-1.5 pb-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                          index > 0 && 'conversation-turn-divider',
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
                onClick={jumpToLatest}
              >
                <ChevronDown aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
});
