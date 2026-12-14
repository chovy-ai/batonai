import { useEffect, useRef } from 'react';

const FIND_HIGHLIGHT_NAME = 'baton-thread-find';
const FIND_ACTIVE_HIGHLIGHT_NAME = 'baton-thread-find-active';

export interface ActiveFindTarget {
  readonly entryId: string;
  readonly occurrence: number;
}

interface IndexedTextNode {
  readonly node: Text;
  readonly start: number;
  readonly end: number;
}

function collectTextNodes(container: Element): { full: string; textNodes: IndexedTextNode[] } {
  const doc = container.ownerDocument;
  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: IndexedTextNode[] = [];
  let full = '';

  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    const parent = current.parentElement;
    const val = current.nodeValue ?? '';
    if (!parent || !val || parent.closest('[data-thread-find-ignore="true"]')) {
      continue;
    }
    const start = full.length;
    full += val;
    textNodes.push({ node: current as Text, start, end: full.length });
  }
  return { full, textNodes };
}

function advanceCursor(
  nodes: readonly IndexedTextNode[],
  cursor: number,
  target: number,
  strict: boolean,
): number {
  let next = cursor;
  while (next < nodes.length) {
    const end = nodes[next]?.end ?? 0;
    if (strict ? end <= target : end < target) {
      next += 1;
    } else {
      break;
    }
  }
  return next;
}

function collectMatchRangesInContainer(container: Element, needle: string): Range[] {
  const ranges: Range[] = [];
  const doc = container.ownerDocument;
  const { full, textNodes } = collectTextNodes(container);
  const lower = full.toLowerCase();
  let searchFrom = 0;
  let nodeCursor = 0;

  while (searchFrom <= lower.length) {
    const idx = lower.indexOf(needle, searchFrom);
    if (idx < 0) {
      break;
    }
    const endIdx = idx + needle.length;
    nodeCursor = advanceCursor(textNodes, nodeCursor, idx, true);
    const startEntry = textNodes[nodeCursor];
    const endCursor = advanceCursor(textNodes, nodeCursor, endIdx, false);
    const endEntry = textNodes[endCursor];
    if (startEntry && endEntry) {
      const range = doc.createRange();
      range.setStart(startEntry.node, Math.max(0, idx - startEntry.start));
      range.setEnd(endEntry.node, Math.max(0, endIdx - endEntry.start));
      ranges.push(range);
    }
    searchFrom = idx + Math.max(1, needle.length);
  }
  return ranges;
}

function revealHiddenAncestors(range: Range): void {
  const startEl =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  if (!startEl) {
    return;
  }
  const foldTarget = startEl.closest<HTMLElement>('[data-thread-find-fold="true"]');
  if (foldTarget) {
    foldTarget.dispatchEvent(new Event('beforematch', { bubbles: true }));
  }
  const hiddenTarget = startEl.closest<HTMLElement>('[hidden="until-found"]');
  if (hiddenTarget) {
    hiddenTarget.dispatchEvent(new Event('beforematch', { bubbles: true }));
  }
}

function scrollRangeIntoView(range: Range, scrollContainer: HTMLElement): void {
  const rect = range.getBoundingClientRect();
  if (rect.height <= 0 && rect.width <= 0) {
    return;
  }

  // Scroll horizontally inside overflowing code blocks / tables first.
  const startEl =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  for (let el = startEl; el && el !== scrollContainer; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2) {
      const box = el.getBoundingClientRect();
      if (rect.left < box.left + 16 || rect.right > box.right - 16) {
        el.scrollLeft += rect.left - box.left - Math.min(48, el.clientWidth / 4);
      }
    }
  }

  // Scroll vertically inside the timeline viewport with 96px breathing room.
  const vpRect = scrollContainer.getBoundingClientRect();
  const margin = Math.min(96, scrollContainer.clientHeight / 3);
  if (rect.top < vpRect.top + margin || rect.bottom > vpRect.bottom - margin) {
    const targetTop =
      scrollContainer.scrollTop + rect.top - vpRect.top - scrollContainer.clientHeight / 2;
    scrollContainer.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }
}

function collectRangesForViewport(
  scrollElement: HTMLElement,
  needle: string,
  activeTarget?: ActiveFindTarget,
): { allRanges: Range[]; activeRange: Range | null } {
  const allRanges: Range[] = [];
  let activeRange: Range | null = null;
  const entryNodes = scrollElement.querySelectorAll<HTMLElement>('[data-entry-id]');
  if (entryNodes.length > 0) {
    for (const node of entryNodes) {
      const entryId = node.dataset.entryId;
      for (const [idx, range] of collectMatchRangesInContainer(node, needle).entries()) {
        if (activeTarget && entryId === activeTarget.entryId && idx === activeTarget.occurrence) {
          activeRange = range;
        } else {
          allRanges.push(range);
        }
      }
    }
    return { allRanges, activeRange };
  }
  for (const [idx, range] of collectMatchRangesInContainer(scrollElement, needle).entries()) {
    if (activeTarget && idx === activeTarget.occurrence) {
      activeRange = range;
    } else {
      allRanges.push(range);
    }
  }
  return { allRanges, activeRange };
}

function applyCustomHighlights(
  scrollElement: HTMLElement,
  registry: HighlightRegistry | undefined,
  allRanges: readonly Range[],
  activeRange: Range | null,
): void {
  if (typeof Highlight === 'undefined' || !registry) {
    return;
  }
  if (allRanges.length > 0) {
    registry.set(FIND_HIGHLIGHT_NAME, new Highlight(...allRanges));
  } else {
    registry.delete(FIND_HIGHLIGHT_NAME);
  }
  if (activeRange) {
    registry.set(FIND_ACTIVE_HIGHLIGHT_NAME, new Highlight(activeRange));
  } else {
    registry.delete(FIND_ACTIVE_HIGHLIGHT_NAME);
  }
  if (allRanges.length > 0 || activeRange) {
    scrollElement.dataset.threadFindHighlights = 'true';
  } else {
    delete scrollElement.dataset.threadFindHighlights;
  }
}

/**
 * Paints non-invasive CSS Custom Highlight ranges for thread find queries and scrolls
 * the active occurrence into view (expanding folded user messages / details via beforematch).
 */
export function useThreadFindHighlights(input: {
  readonly scrollElement: HTMLElement | null;
  readonly open: boolean;
  readonly query: string;
  readonly activeTarget?: ActiveFindTarget;
  readonly revision: number | string;
}): void {
  const { scrollElement, open, query, activeTarget, revision } = input;
  const paintedRevisionRef = useRef<number | string | undefined>(undefined);

  useEffect(() => {
    paintedRevisionRef.current = revision;
    const registry = typeof CSS !== 'undefined' ? CSS.highlights : undefined;
    const clear = () => {
      registry?.delete(FIND_HIGHLIGHT_NAME);
      registry?.delete(FIND_ACTIVE_HIGHLIGHT_NAME);
      if (scrollElement) {
        delete scrollElement.dataset.threadFindHighlights;
      }
    };

    const needle = query.trim().toLowerCase();
    if (!open || !needle || !scrollElement) {
      clear();
      return;
    }

    const paint = () => {
      const { allRanges, activeRange } = collectRangesForViewport(
        scrollElement,
        needle,
        activeTarget,
      );
      applyCustomHighlights(scrollElement, registry, allRanges, activeRange);
      if (activeRange) {
        revealHiddenAncestors(activeRange);
        scrollRangeIntoView(activeRange, scrollElement);
      }
    };

    const frame = window.requestAnimationFrame(paint);
    return () => {
      window.cancelAnimationFrame(frame);
      clear();
    };
  }, [activeTarget, open, query, revision, scrollElement]);
}
