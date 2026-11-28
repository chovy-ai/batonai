import { memo, type ReactNode, useLayoutEffect, useRef } from 'react';
import { panelMotion } from '../../lib/panel-motion';

function queueItems(list: HTMLUListElement) {
  return [...list.children].flatMap((item) =>
    item instanceof HTMLElement && item.dataset.submissionId
      ? [{ item, id: item.dataset.submissionId }]
      : [],
  );
}

function queueOffsets(list: HTMLUListElement) {
  return new Map(
    queueItems(list).map(({ item, id }) => {
      const transform = getComputedStyle(item).transform;
      return [id, transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42];
    }),
  );
}

function queuePositions(list: HTMLUListElement) {
  const top = list.getBoundingClientRect().top;
  return queueItems(list).map(({ item, id }) => ({
    item,
    id,
    top: item.getBoundingClientRect().top - top,
  }));
}

/** Keyed queue items move without being remounted or moving keyboard focus. */
export const ConversationQueueList = memo(function ConversationQueueList({
  children,
}: {
  readonly children: ReactNode;
}) {
  const root = useRef<HTMLUListElement>(null);
  const positions = useRef(new Map<string, number>());
  const animations = useRef(new Set<Animation>());
  useLayoutEffect(() => {
    const list = root.current;
    if (!list) {
      return;
    }
    const offsets = animations.current.size > 0 ? queueOffsets(list) : new Map<string, number>();
    for (const animation of animations.current) {
      animation.cancel();
    }
    animations.current.clear();
    const next = new Map<string, number>();
    const timing = panelMotion(list);
    for (const { item, id, top: current } of queuePositions(list)) {
      const position = positions.current.get(id);
      const previous = position === undefined ? undefined : position + (offsets.get(id) ?? 0);
      next.set(id, current);
      if (!timing || previous === undefined || Math.abs(previous - current) < 0.5) {
        continue;
      }
      const animation = item.animate(
        [{ transform: `translateY(${previous - current}px)` }, { transform: 'translateY(0)' }],
        timing,
      );
      animations.current.add(animation);
      animation.onfinish = () => animations.current.delete(animation);
    }
    positions.current = next;
  });
  useLayoutEffect(() => {
    const active = animations.current;
    const list = root.current;
    const observer = new ResizeObserver(() => {
      if (!list || active.size > 0) {
        return;
      }
      positions.current = new Map(queuePositions(list).map(({ id, top }) => [id, top]));
    });
    if (list) {
      observer.observe(list);
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => {
      for (const animation of active) {
        animation.cancel();
      }
      active.clear();
    };
    const change = () => {
      if (reduced.matches) {
        stop();
      }
    };
    reduced.addEventListener('change', change);
    return () => {
      observer.disconnect();
      reduced.removeEventListener('change', change);
      stop();
    };
  }, []);
  return (
    <ul ref={root} data-slot="conversation-queue-list" className="grid min-w-0 gap-1">
      {children}
    </ul>
  );
});
