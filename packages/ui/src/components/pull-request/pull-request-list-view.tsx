import { useVirtualizer } from '@tanstack/react-virtual';
import { memo, useMemo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  PullRequestListRow,
  type PullRequestListRowItem,
  type PullRequestListRowLabels,
} from './pull-request-list-row';

export interface PullRequestListGroupView {
  readonly id: string;
  readonly label: string;
  readonly items: readonly PullRequestListRowItem[];
}

type FlatRow =
  | { readonly kind: 'header'; readonly id: string; readonly label: string; readonly count: number }
  | { readonly kind: 'item'; readonly item: PullRequestListRowItem };

export interface PullRequestListViewProps {
  readonly groups: readonly PullRequestListGroupView[];
  readonly showGroupHeaders: boolean;
  readonly showRepoInRow: boolean;
  readonly selectedKey?: string;
  readonly locale?: string;
  readonly getRowLabels: (item: PullRequestListRowItem) => PullRequestListRowLabels;
  readonly onSelect: (item: PullRequestListRowItem) => void;
  readonly onCopyLink?: (url: string) => void;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestListView = memo(function PullRequestListView({
  groups,
  showGroupHeaders,
  showRepoInRow,
  selectedKey,
  locale = 'en-US',
  getRowLabels,
  onSelect,
  onCopyLink,
  onOpenExternal,
}: PullRequestListViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const flatRows = useMemo<FlatRow[]>(() => {
    const rows: FlatRow[] = [];
    for (const group of groups) {
      if (showGroupHeaders) {
        rows.push({
          kind: 'header',
          id: `header:${group.id}`,
          label: group.label,
          count: group.items.length,
        });
      }
      for (const item of group.items) {
        rows.push({ kind: 'item', item });
      }
    }
    return rows;
  }, [groups, showGroupHeaders]);

  const estimateSize = usePersistCallback((index: number) =>
    flatRows[index]?.kind === 'header' ? 30 : 58,
  );

  const getItemKey = usePersistCallback((index: number) => {
    const row = flatRows[index];
    if (!row) {
      return index;
    }
    return row.kind === 'header' ? row.id : row.item.id;
  });

  const virtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize,
    getItemKey,
    overscan: 8,
  });

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const row = flatRows[virtualRow.index];
          if (!row) {
            return null;
          }
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              className="absolute top-0 left-0 w-full"
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              {row.kind === 'header' ? (
                <div className="flex items-center justify-between px-2.5 pt-2 pb-1 text-2xs font-medium text-muted-foreground">
                  <span className="truncate">{row.label}</span>
                  <span className="shrink-0 tabular-nums">{row.count}</span>
                </div>
              ) : (
                <PullRequestListRow
                  item={row.item}
                  labels={getRowLabels(row.item)}
                  selected={selectedKey === row.item.id}
                  showRepo={showRepoInRow}
                  locale={locale}
                  onSelect={onSelect}
                  onCopyLink={onCopyLink}
                  onOpenExternal={onOpenExternal}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});
