import type { CodeViewScrollTarget } from '@pierre/diffs';
import { useEffect, useLayoutEffect, useState } from 'react';

const STICKY_HEADER_HEIGHT = 32;

interface ScrollRestoreViewer {
  getHeight(): number;
  getScrollHeight(): number;
  getRenderedItems(): readonly { id: string; element?: HTMLElement }[];
  getTopForItem(id: string): number | undefined;
  getContainerElement(): HTMLElement | undefined;
  getScrollTop(): number;
}

export interface ScrollRestoreHandle {
  getInstance(): ScrollRestoreViewer | undefined;
  scrollTo(target: CodeViewScrollTarget): void;
}

interface TopLine {
  readonly id: string;
  readonly lineNumber: number;
  readonly side: 'additions' | 'deletions';
}

interface SavedPosition {
  readonly scrollTop: number;
  readonly line: TopLine | null;
}

const positionByScopeKey = new Map<string, SavedPosition>();

function topLine(viewer: ScrollRestoreViewer): TopLine | null {
  const container = viewer.getContainerElement();
  if (!container) {
    return null;
  }
  const y = container.getBoundingClientRect().top + STICKY_HEADER_HEIGHT + 1;
  for (const { id, element } of viewer.getRenderedItems()) {
    const bounds = element?.getBoundingClientRect();
    if (!bounds || bounds.top > y || bounds.bottom <= y) {
      continue;
    }
    let row = element?.shadowRoot
      ?.elementFromPoint(bounds.left + bounds.width / 2, y)
      ?.closest('[data-line]');
    const next = row?.nextElementSibling;
    if (row && row.getBoundingClientRect().top < y - 1 && next?.hasAttribute('data-line')) {
      row = next;
    }
    const lineNumber = Number(row?.getAttribute('data-line'));
    if (!row || !Number.isInteger(lineNumber)) {
      return null;
    }
    const side =
      row.getAttribute('data-line-type') === 'change-deletion' ? 'deletions' : 'additions';
    return { id, lineNumber, side };
  }
  return null;
}

export function createCodeViewScrollRestore() {
  let scopeKey: string | null = null;
  let settled = true;
  let loadMore: (() => void) | null = null;
  let viewer: ScrollRestoreViewer | undefined;
  let handle: ScrollRestoreHandle | null = null;
  let pending: SavedPosition | null = null;
  let userScrolled = false;

  const flush = () => {
    if (pending === null || !viewer || !handle || viewer.getHeight() === 0) {
      return;
    }
    const { line } = pending;
    if (!userScrolled && line !== null && viewer.getTopForItem(line.id) !== undefined) {
      pending = null;
      handle.scrollTo({ type: 'line', ...line, align: 'start' });
      return;
    }
    const maxScrollTop = viewer.getScrollHeight() - viewer.getHeight();
    if ((maxScrollTop < pending.scrollTop || line !== null) && !settled) {
      loadMore?.();
      return;
    }
    if (userScrolled || pending.scrollTop <= 0) {
      pending = null;
      return;
    }
    const anchor = viewer.getRenderedItems()[0];
    const anchorTop = anchor && viewer.getTopForItem(anchor.id);
    if (!anchor || anchorTop === undefined) {
      return;
    }
    const offset = anchorTop - pending.scrollTop;
    pending = null;
    handle.scrollTo({ type: 'item', id: anchor.id, align: 'start', offset });
  };

  return {
    update(nextScopeKey: string | null, nextSettled: boolean, nextLoadMore: (() => void) | null) {
      scopeKey = nextScopeKey;
      settled = nextSettled;
      loadMore = nextLoadMore;
    },
    attach(next: ScrollRestoreHandle | null) {
      handle = next;
      const instance = next?.getInstance();
      if (instance && instance !== viewer) {
        viewer = instance;
        pending = scopeKey === null ? null : (positionByScopeKey.get(scopeKey) ?? null);
        userScrolled = false;
      }
      flush();
    },
    onScroll(scrollTop: number, source: object) {
      if (source !== viewer || scopeKey === null) {
        return;
      }
      if (pending !== null && !userScrolled && scrollTop === 0) {
        return;
      }
      if (pending !== null) {
        userScrolled = true;
      }
      if (scrollTop === 0) {
        positionByScopeKey.delete(scopeKey);
      } else {
        positionByScopeKey.set(scopeKey, { scrollTop, line: null });
      }
    },
    leave() {
      const saved = scopeKey === null ? undefined : positionByScopeKey.get(scopeKey);
      if (scopeKey === null || !saved || !viewer || viewer.getScrollTop() !== saved.scrollTop) {
        return;
      }
      const line = topLine(viewer);
      if (line !== null) {
        positionByScopeKey.set(scopeKey, { ...saved, line });
      }
    },
    discard() {
      pending = null;
      userScrolled = false;
      if (scopeKey !== null) {
        positionByScopeKey.delete(scopeKey);
      }
    },
    flush,
  };
}

export function useCodeViewScrollRestore(
  scopeKey: string | null,
  settled = true,
  loadMore: (() => void) | null = null,
) {
  const [restore] = useState(createCodeViewScrollRestore);
  restore.update(scopeKey, settled, loadMore);
  useEffect(() => restore.flush());
  useLayoutEffect(() => () => restore.leave(), [restore]);
  return restore;
}
