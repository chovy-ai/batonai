import { memo, type PointerEvent, type ReactNode, type Ref } from 'react';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { TimelineViewportHistoryHeader } from './timeline-viewport-history-header';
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
  readonly anchorEntryId?: string | null;
  readonly onReleaseAnchor?: () => void;
  readonly hasOlder?: boolean;
  readonly loadingOlder?: boolean;
  readonly loadOlderError?: string | null;
  readonly topFadeEnabled?: boolean;
  readonly findOpen?: boolean;
  readonly bottomSummary?: string;
  readonly footerSlot?: ReactNode;
  readonly footerInset?: number;
  readonly labels: TimelineViewportLabels;
  readonly onLoadOlder?: () => void;
  readonly onVisibleRangeChange?: (range: TimelineViewportVisibleRange) => void;
  readonly overlay?: ReactNode;
  readonly className?: string;
  readonly ref?: Ref<TimelineViewportHandle>;
}

const EMPTY_ITEMS: readonly unknown[] = [];

function preventPointerDown(event: PointerEvent<HTMLButtonElement>) {
  event.preventDefault();
}

export const TimelineViewport = memo(function TimelineViewport<T = unknown>({
  children,
  items = EMPTY_ITEMS as readonly T[],
  getItemKey,
  renderItem,
  alwaysRenderIds,
  sessionKey,
  autoFollowKey,
  anchorEntryId,
  onReleaseAnchor,
  hasOlder = false,
  loadingOlder = false,
  loadOlderError,
  topFadeEnabled = false,
  findOpen = false,
  bottomSummary,
  footerSlot,
  footerInset = 0,
  labels,
  onLoadOlder,
  onVisibleRangeChange,
  overlay,
  className,
  ref,
}: TimelineViewportProps<T>) {
  const isVirtualized = Boolean(renderItem && getItemKey && items.length > 0);
  const controller = useTimelineViewportController({
    items,
    getItemKey,
    isVirtualized,
    alwaysRenderIds,
    sessionKey,
    autoFollowKey,
    anchorEntryId,
    onReleaseAnchor,
    onLoadOlder,
    onVisibleRangeChange,
    ref,
  });
  const virtualItems = isVirtualized ? controller.virtualizer.getVirtualItems() : [];
  const showVirtualRows = Boolean(isVirtualized && renderItem && getItemKey);

  return (
    <div
      data-slot="timeline-viewport"
      className={cn('relative flex min-h-0 flex-1 flex-col', className)}
    >
      {overlay}
      <div
        ref={controller.scrollRef}
        tabIndex={-1}
        data-assistant-citation-viewport="true"
        onScroll={controller.emitScrollState}
        className={cn(
          'scrollbar-gutter-both flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 [overflow-anchor:none] sm:px-12',
          topFadeEnabled && 'topbar-scroll-fade',
        )}
      >
        <div
          aria-hidden
          className={
            topFadeEnabled
              ? 'h-(--baton-workspace-titlebar-scroll-fade-height) shrink-0'
              : 'h-3 shrink-0 sm:h-4'
          }
        />
        <div
          data-timeline-content-lane="true"
          className="mx-auto flex w-full max-w-(--baton-chat-content-max-width) flex-col gap-4"
        >
          <TimelineViewportHistoryHeader
            hasOlder={hasOlder}
            loadingOlder={loadingOlder}
            loadOlderError={loadOlderError}
            labels={labels}
            onLoadOlder={onLoadOlder}
            onClick={controller.handleLoadOlder}
          />
          {showVirtualRows && renderItem && getItemKey ? (
            <div
              className="relative w-full"
              style={{ height: controller.virtualizer.getTotalSize() }}
            >
              {virtualItems.map((vItem) => {
                const item = items[vItem.index];
                if (item === undefined) {
                  return null;
                }
                return (
                  <div
                    key={vItem.key}
                    data-index={vItem.index}
                    data-entry-id={getItemKey(item, vItem.index)}
                    ref={controller.virtualizer.measureElement}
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
          {footerSlot}
        </div>
        {footerInset > 0 ? (
          <div aria-hidden className="shrink-0" style={{ height: footerInset }} />
        ) : null}
        <div aria-hidden className="h-3 shrink-0 sm:h-4" />
      </div>
      {controller.showJumpButton && !findOpen ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center py-1.5">
          <Button
            variant="glass"
            size="xs"
            data-scroll-to-end="true"
            aria-label={labels.jumpToBottom}
            onPointerDown={preventPointerDown}
            onClick={controller.handleJumpToBottom}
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
