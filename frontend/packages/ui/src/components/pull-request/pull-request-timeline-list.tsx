import { useVirtualizer } from '@tanstack/react-virtual';
import { memo, type UIEvent, useLayoutEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { GitPullRequestArrow } from '../../icons';
import { BoundedStateCache } from './pull-request-section-logic';
import {
  type PullRequestTimelineLabels,
  PullRequestTimelineRow,
  type PullRequestTimelineRowItem,
} from './pull-request-timeline-row';

const scrollTopByKey = new BoundedStateCache<number>(128);

export interface PullRequestTimelineListProps {
  readonly items: readonly PullRequestTimelineRowItem[];
  readonly scrollKey?: string;
  readonly scopeKey?: string;
  readonly repoBaseUrl?: string;
  readonly busy?: boolean;
  readonly emptyLabel: string;
  readonly locale?: string;
  readonly labels?: PullRequestTimelineLabels;
  readonly onOpenCommit?: (sha: string, htmlUrl?: string) => void;
  readonly onToggleResolved?: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
  readonly onUpdateComment?: (commentId: number, body: string) => Promise<boolean> | boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestTimelineList = memo(function PullRequestTimelineList({
  items,
  scrollKey = '',
  scopeKey = '',
  repoBaseUrl,
  busy = false,
  emptyLabel,
  locale = 'en-US',
  labels,
  onOpenCommit,
  onToggleResolved,
  onUpdateComment,
  onOpenExternal,
}: PullRequestTimelineListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (!node || !scrollKey) {
      return;
    }
    const saved = scrollTopByKey.get(scrollKey) ?? 0;
    node.scrollTop = saved;
  }, [scrollKey]);

  const handleScroll = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    if (scrollKey) {
      scrollTopByKey.set(scrollKey, event.currentTarget.scrollTop);
    }
  });

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const item = items[index];
      if (!item) {
        return 56;
      }
      if (item.kind === 'review_thread' || item.kind === 'review') {
        return 112;
      }
      return 64;
    },
    getItemKey: (index) => items[index]?.id ?? index,
    overscan: 8,
  });

  if (items.length === 0) {
    return (
      <div className="h-full overflow-y-auto px-4 py-5 outline-none">
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
          <GitPullRequestArrow aria-hidden className="mb-2 size-5" />
          <p className="text-xs">{emptyLabel}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      tabIndex={-1}
      className="h-full min-h-0 flex-1 overflow-y-auto px-4 py-5 outline-none"
    >
      <div className="relative mx-auto w-full max-w-3xl before:absolute before:top-6 before:bottom-10 before:left-[15px] before:w-px before:bg-border/65">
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
                  scopeKey={scopeKey}
                  repoBaseUrl={repoBaseUrl}
                  busy={busy}
                  locale={locale}
                  labels={labels}
                  onOpenCommit={onOpenCommit}
                  onToggleResolved={onToggleResolved}
                  onUpdateComment={onUpdateComment}
                  onOpenExternal={onOpenExternal}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
