import { useVirtualizer } from '@tanstack/react-virtual';
import { type MouseEvent, memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { X } from '../../icons';
import { Button } from '../button/button';

export interface PullRequestPendingCommentView {
  readonly id: string;
  readonly path: string;
  readonly line: number;
  readonly body: string;
}

export interface PullRequestComposerPendingListProps {
  readonly items: readonly PullRequestPendingCommentView[];
  readonly busy: boolean;
  readonly removeAriaLabel: string;
  readonly onRemove?: (id: string) => void;
}

export const PullRequestComposerPendingList = memo(function PullRequestComposerPendingList({
  items,
  busy,
  removeAriaLabel,
  onRemove,
}: PullRequestComposerPendingListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    getItemKey: (index) => items[index]?.id ?? index,
    overscan: 4,
  });

  const handleRemove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.commentId;
    if (id) {
      onRemove?.(id);
    }
  });

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      ref={scrollRef}
      className="max-h-36 overflow-y-auto rounded-md border border-border/60 bg-muted/25 p-2"
    >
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
              className="absolute top-0 left-0 w-full pb-1.5"
              style={{ transform: `translateY(${row.start}px)` }}
            >
              <div className="flex items-start gap-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-2xs text-muted-foreground">
                    {item.path}:{item.line}
                  </div>
                  <div className="truncate text-foreground">{item.body}</div>
                </div>
                {onRemove ? (
                  <Button
                    size="icon-xs"
                    variant="ghost-muted"
                    aria-label={removeAriaLabel}
                    data-comment-id={item.id}
                    disabled={busy}
                    onClick={handleRemove}
                  >
                    <X aria-hidden className="size-3" />
                  </Button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
