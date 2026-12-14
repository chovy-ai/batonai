import { usePersistCallback } from '@batonai/ui';
import type { PullRequestListRowItem } from '@batonai/ui/components';
import { type RefObject, useEffect, useRef, useState } from 'react';

const SWEEP_DRAG_DISTANCE_PX = 6;

function findRowKeyAtY(viewport: HTMLElement, y: number): string | null {
  const bounds = viewport.getBoundingClientRect();
  const clampedY = Math.min(Math.max(y, bounds.top), bounds.bottom - 1);
  let hitId: string | null = null;
  for (const node of viewport.querySelectorAll<HTMLElement>('[data-pull-request-key]')) {
    if (hitId !== null && node.getBoundingClientRect().top > clampedY) {
      break;
    }
    hitId = node.dataset.pullRequestKey ?? null;
  }
  return hitId;
}

export interface UsePullRequestCloseSweepInput {
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly orderedItems: readonly PullRequestListRowItem[];
  readonly itemGroupById: ReadonlyMap<string, string>;
  readonly closingKeySet: ReadonlySet<string>;
  readonly resetKey: string;
  readonly onBatchClose: (items: readonly PullRequestListRowItem[]) => void;
}

export function usePullRequestCloseSweep({
  scrollRef,
  orderedItems,
  itemGroupById,
  closingKeySet,
  resetKey,
  onBatchClose,
}: UsePullRequestCloseSweepInput) {
  const [sweepingKeys, setSweepingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const cleanupRef = useRef<(() => void) | null>(null);

  const readLatest = usePersistCallback(() => ({
    orderedItems,
    itemGroupById,
    closingKeySet,
    onBatchClose,
  }));

  useEffect(() => {
    void resetKey;
    return () => {
      cleanupRef.current?.();
    };
  }, [resetKey]);

  const startCloseSweep = usePersistCallback(
    (origin: PullRequestListRowItem, startEvent: PointerEvent) => {
      cleanupRef.current?.();
      if (origin.status !== 'open' || readLatest().closingKeySet.has(origin.id)) {
        return;
      }

      const originGroup = readLatest().itemGroupById.get(origin.id);
      const startY = startEvent.clientY;
      let started = false;
      let sweptIds: string[] = [];

      const canClose = (item: PullRequestListRowItem) =>
        item.status === 'open' &&
        readLatest().itemGroupById.get(item.id) === originGroup &&
        !readLatest().closingKeySet.has(item.id);

      const computeRange = (targetId: string) => {
        const latest = readLatest().orderedItems;
        const fromIdx = latest.findIndex((item) => item.id === origin.id);
        const toIdx = latest.findIndex((item) => item.id === targetId);
        if (fromIdx < 0 || toIdx < 0) {
          return [];
        }
        const [start, end] = fromIdx <= toIdx ? [fromIdx, toIdx] : [toIdx, fromIdx];
        return latest
          .slice(start, end + 1)
          .filter(canClose)
          .map((item) => item.id);
      };

      const finish = (commit: boolean) => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('keydown', onKeyDown, true);
        cleanupRef.current = null;
        setSweepingKeys(new Set());
        if (commit && started && sweptIds.length > 0) {
          const idSet = new Set(sweptIds);
          const batch = readLatest().orderedItems.filter(
            (item) => idSet.has(item.id) && canClose(item),
          );
          if (batch.length > 0) {
            readLatest().onBatchClose(batch);
          }
        }
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!started && Math.abs(event.clientY - startY) < SWEEP_DRAG_DISTANCE_PX) {
          return;
        }
        started = true;
        const viewport = scrollRef.current;
        if (!viewport) {
          return;
        }
        const bounds = viewport.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right) {
          sweptIds = [];
          setSweepingKeys(new Set());
          return;
        }
        const hitId = findRowKeyAtY(viewport, event.clientY);
        if (hitId) {
          sweptIds = computeRange(hitId);
          setSweepingKeys(new Set(sweptIds));
        }
      };

      const onPointerUp = () => finish(true);
      const onPointerCancel = () => finish(false);
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          finish(false);
        }
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      window.addEventListener('keydown', onKeyDown, true);
      cleanupRef.current = () => finish(false);
    },
  );

  return { sweepingKeys, startCloseSweep };
}
