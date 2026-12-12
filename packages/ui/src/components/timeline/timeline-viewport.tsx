import { memo, type ReactNode, type Ref } from 'react';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';
import {
  type TimelineViewportHandle,
  type TimelineViewportVisibleRange,
  useTimelineViewportController,
} from './use-timeline-viewport';

export type { TimelineViewportHandle, TimelineViewportVisibleRange };

export interface TimelineViewportLabels {
  readonly loadOlder: string;
  readonly loadingOlder: string;
  readonly jumpToBottom: string;
}

export interface TimelineViewportProps<T = unknown> {
  readonly children?: ReactNode;
  readonly items?: readonly T[];
  readonly getItemKey?: (item: T, index: number) => string;
  readonly renderItem?: (item: T, index: number) => ReactNode;
  readonly alwaysRenderIds?: ReadonlySet<string>;
  readonly sessionKey?: string;
  readonly autoFollowKey?: string | number;
  readonly hasOlder?: boolean;
  readonly loadingOlder?: boolean;
  readonly bottomSummary?: string;
  readonly labels: TimelineViewportLabels;
  readonly onLoadOlder?: () => void;
  readonly onVisibleRangeChange?: (range: TimelineViewportVisibleRange) => void;
  readonly overlay?: ReactNode;
  readonly className?: string;
  readonly ref?: Ref<TimelineViewportHandle>;
}

const EMPTY_ITEMS: readonly unknown[] = [];

export const TimelineViewport = memo(function TimelineViewport<T = unknown>({
  children,
  items = EMPTY_ITEMS as readonly T[],
  getItemKey,
  renderItem,
  alwaysRenderIds,
  sessionKey,
  autoFollowKey,
  hasOlder = false,
  loadingOlder = false,
  bottomSummary,
  labels,
  onLoadOlder,
  onVisibleRangeChange,
  overlay,
  className,
  ref,
}: TimelineViewportProps<T>) {
  const isVirtualized = Boolean(renderItem && getItemKey && items.length > 0);
  const {
    scrollRef,
    virtualizer,
    showJumpButton,
    emitScrollState,
    handleLoadOlder,
    handleJumpToBottom,
  } = useTimelineViewportController({
    items,
    getItemKey,
    isVirtualized,
    alwaysRenderIds,
    sessionKey,
    autoFollowKey,
    onLoadOlder,
    onVisibleRangeChange,
    ref,
  });

  const virtualItems = isVirtualized ? virtualizer.getVirtualItems() : [];

  return (
    <div
      data-slot="timeline-viewport"
      className={cn('relative flex min-h-0 flex-1 flex-col', className)}
    >
      {overlay}
      <div
        ref={scrollRef}
        data-assistant-citation-viewport="true"
        onScroll={emitScrollState}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-6"
      >
        <div className="mx-auto flex w-full max-w-(--baton-chat-content-max-width) flex-col gap-4">
          {hasOlder && onLoadOlder ? (
            <div className="flex items-center gap-3 py-1 select-none">
              <span className="h-px flex-1 bg-border/70" aria-hidden />
              <Button
                variant="ghost-muted"
                size="xs"
                disabled={loadingOlder}
                onClick={handleLoadOlder}
              >
                {loadingOlder ? <Spinner className="size-3" /> : null}
                <span>{loadingOlder ? labels.loadingOlder : labels.loadOlder}</span>
              </Button>
              <span className="h-px flex-1 bg-border/70" aria-hidden />
            </div>
          ) : null}

          {isVirtualized && renderItem && getItemKey ? (
            <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
              {virtualItems.map((vItem) => {
                const item = items[vItem.index];
                if (item === undefined) {
                  return null;
                }
                const entryId = getItemKey(item, vItem.index);
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    data-entry-id={entryId}
                    ref={virtualizer.measureElement}
                    className="absolute top-0 left-0 w-full pb-4"
                    style={{ transform: `translateY(${vItem.start}px)` }}
                  >
                    {renderItem(item, vItem.index)}
                  </div>
                );
              })}
            </div>
          ) : (
            children
          )}
        </div>
      </div>

      {showJumpButton ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
          <Button
            variant="glass"
            size="xs"
            aria-label={labels.jumpToBottom}
            onClick={handleJumpToBottom}
            className="pointer-events-auto"
          >
            <ChevronDown className="size-3.5" aria-hidden />
            <span>{labels.jumpToBottom}</span>
            {bottomSummary ? (
              <span className="text-muted-foreground">· {bottomSummary}</span>
            ) : null}
          </Button>
        </div>
      ) : null}
    </div>
  );
}) as <T = unknown>(props: TimelineViewportProps<T>) => ReactNode;
