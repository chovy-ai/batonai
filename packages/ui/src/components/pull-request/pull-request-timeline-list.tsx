import { useVirtualizer } from '@tanstack/react-virtual';
import { memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  PullRequestTimelineRow,
  type PullRequestTimelineRowItem,
} from './pull-request-timeline-row';

export interface PullRequestTimelineListProps {
  readonly items: readonly PullRequestTimelineRowItem[];
  readonly emptyLabel: string;
  readonly locale?: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly openExternalLabel: string;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestTimelineList = memo(function PullRequestTimelineList({
  items,
  emptyLabel,
  locale = 'en-US',
  copyLabel,
  copiedLabel,
  openExternalLabel,
  onOpenExternal,
}: PullRequestTimelineListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const estimateSize = usePersistCallback((index: number) => {
    const item = items[index];
    if (!item) {
      return 48;
    }
    if (item.kind === 'comment_group' || item.kind === 'review') {
      return 96;
    }
    return 40;
  });

  const getItemKey = usePersistCallback((index: number) => items[index]?.id ?? index);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize,
    getItemKey,
    overscan: 8,
  });

  if (items.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((row) => {
          const item = items[row.index];
          if (!item) {
            return null;
          }
          return (
            <div
              key={row.key}
              data-index={row.index}
              ref={virtualizer.measureElement}
              className="absolute top-0 left-0 w-full"
              style={{ transform: `translateY(${row.start}px)` }}
            >
              <PullRequestTimelineRow
                item={item}
                locale={locale}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
                openExternalLabel={openExternalLabel}
                onOpenExternal={onOpenExternal}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});
