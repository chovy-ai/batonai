import { memo, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { getVirtualizedScrollFadeClassName } from '../scroll-area/get-virtualized-scroll-fade-class-name';
import { WorkItemRow, type WorkItemView } from './work-item-row';

export interface WorkActivityGroupListProps {
  readonly items: readonly WorkItemView[];
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onLoadChangeDiff?: (itemId: string, changeIndex: number) => void;
  readonly onOpenDiff?: (path: string) => void;
  readonly loadFullDiffLabel?: string;
  readonly openDiffLabel?: string;
}

export const WorkActivityGroupList = memo(function WorkActivityGroupList({
  items,
  onPreviewImage,
  onLoadChangeDiff,
  onOpenDiff,
  loadFullDiffLabel,
  openDiffLabel,
}: WorkActivityGroupListProps) {
  const [scrollFade, setScrollFade] = useState({ top: false, bottom: false });
  const listRef = useRef<HTMLDivElement | null>(null);

  const updateScrollFades = usePersistCallback(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    const top = el.scrollTop > 1;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    setScrollFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  });

  useLayoutEffect(() => {
    if (items.length >= 0) {
      updateScrollFades();
    }
  }, [items.length]);

  return (
    <div
      ref={listRef}
      onScroll={updateScrollFades}
      className={cn(
        'max-h-[min(18rem,50dvh)] min-w-0 overflow-x-hidden overflow-y-auto ps-4',
        getVirtualizedScrollFadeClassName(scrollFade),
      )}
    >
      <div className="flex min-w-0 flex-col">
        {items.map((item) => (
          <WorkItemRow
            key={item.id}
            item={item}
            onPreviewImage={onPreviewImage}
            onLoadChangeDiff={onLoadChangeDiff}
            onOpenDiff={onOpenDiff}
            loadFullDiffLabel={loadFullDiffLabel}
            openDiffLabel={openDiffLabel}
          />
        ))}
      </div>
    </div>
  );
});
