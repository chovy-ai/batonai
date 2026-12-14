import type {
  CodeViewScrollTarget,
  FileDiffMetadata,
  SelectedLineRange,
  SelectionSide,
} from '@pierre/diffs';
import { useEffect, useState } from 'react';

interface RenderedRevealItem {
  readonly id: string;
  readonly instance: {
    getDiffForSearch?(): FileDiffMetadata | undefined;
    revealLine?(line: number, side?: SelectionSide): boolean;
    expandHunk?(hunkIndex: number, direction: 'up' | 'down', lineCount: number): void;
    getLinePosition(
      line: number,
      side?: SelectionSide,
    ): { top: number; height: number } | undefined;
  };
}

export interface FileRevealHandle {
  getInstance(): { getRenderedItems?(): readonly RenderedRevealItem[] } | undefined;
  getItem(id: string): { collapsed?: boolean } | undefined;
  scrollTo(target: CodeViewScrollTarget): void;
}

interface PendingReveal {
  id: string;
  range?: SelectedLineRange;
  positionedFile?: boolean;
  loadingFile?: boolean;
  settling?: boolean;
}

const REVEAL_CONTEXT_LINES = 10;

function expandPartialDiffToLine(
  diff: FileDiffMetadata,
  line: number,
  expandHunk: (hunkIndex: number, direction: 'up' | 'down', lineCount: number) => void,
): boolean {
  const { hunks } = diff;
  if (
    hunks.some(
      (hunk) => line >= hunk.additionStart && line < hunk.additionStart + hunk.additionCount,
    )
  ) {
    return false;
  }
  const next = hunks.findIndex((hunk) => line < hunk.additionStart);
  const previous = next === -1 ? hunks.at(-1) : hunks[next - 1];
  const fromStart = line - (previous ? previous.additionStart + previous.additionCount : 1) + 1;
  const after = next === -1 ? undefined : hunks[next];
  if (after === undefined) {
    expandHunk(hunks.length, 'up', fromStart + REVEAL_CONTEXT_LINES);
  } else if (fromStart <= after.additionStart - line) {
    expandHunk(next, 'up', fromStart + REVEAL_CONTEXT_LINES);
  } else {
    expandHunk(next, 'down', after.additionStart - line + REVEAL_CONTEXT_LINES);
  }
  return true;
}

function mapDeletionToAdditionLine(
  diff: FileDiffMetadata | undefined,
  line: number,
  side: SelectionSide | undefined,
): number {
  if (side !== 'deletions' || !diff) {
    return line;
  }
  const next = diff.hunks.find((hunk) => line < hunk.deletionStart + hunk.deletionCount);
  if (next) {
    return line + next.additionStart - next.deletionStart;
  }
  const last = diff.hunks.at(-1);
  if (last) {
    return line + last.additionStart + last.additionCount - last.deletionStart - last.deletionCount;
  }
  return line;
}

function isLineRemovedInDiff(
  diff: FileDiffMetadata,
  line: number,
  side: SelectionSide | undefined,
): boolean {
  return (
    side === 'deletions' &&
    diff.hunks.some(
      (hunk) => line >= hunk.deletionStart && line < hunk.deletionStart + hunk.deletionCount,
    )
  );
}

function expandPartialRangeIfNeeded(
  rendered: RenderedRevealItem,
  pending: PendingReveal,
  range: SelectedLineRange,
): boolean {
  const diff = rendered.instance.getDiffForSearch?.();
  const expandHunk = rendered.instance.expandHunk;
  if (!diff?.isPartial || !expandHunk) {
    return false;
  }
  if (pending.loadingFile) {
    return true;
  }
  const startLine = mapDeletionToAdditionLine(diff, range.start, range.side);
  const endSide = range.endSide ?? range.side;
  const endLine = mapDeletionToAdditionLine(diff, range.end, endSide);
  const outside = [
    ...new Set([
      ...(isLineRemovedInDiff(diff, range.start, range.side) ? [] : [startLine]),
      ...(isLineRemovedInDiff(diff, range.end, endSide) ? [] : [endLine]),
    ]),
  ];
  const opened = outside.map((line) => expandPartialDiffToLine(diff, line, expandHunk));
  if (opened.some(Boolean)) {
    pending.loadingFile = true;
    return true;
  }
  return false;
}

function ensureRenderedRangeReady(
  viewer: FileRevealHandle,
  renderedItems: readonly RenderedRevealItem[],
  pending: PendingReveal,
  range: SelectedLineRange,
): boolean {
  const rendered = renderedItems.find((entry) => entry.id === pending.id);
  if (!rendered) {
    if (!pending.positionedFile) {
      pending.positionedFile = true;
      viewer.scrollTo({ type: 'item', id: pending.id, align: 'start' });
    }
    return false;
  }
  if (expandPartialRangeIfNeeded(rendered, pending, range)) {
    return false;
  }
  const endSide = range.endSide ?? range.side;
  const startExpanded = rendered.instance.revealLine?.(range.start, range.side);
  const endExpanded = rendered.instance.revealLine?.(range.end, endSide);
  if (startExpanded || endExpanded) {
    return false;
  }
  return Boolean(
    rendered.instance.getLinePosition(range.start, range.side) &&
      rendered.instance.getLinePosition(range.end, endSide),
  );
}

export function createCodeViewFileReveal() {
  let viewer: FileRevealHandle | null = null;
  let detachedInstance: object | undefined;
  let pending: PendingReveal | null = null;

  const flush = () => {
    if (pending === null || viewer === null) {
      return;
    }
    const item = viewer.getItem(pending.id);
    if (!viewer.getInstance() || item === undefined || item.collapsed === true) {
      return;
    }
    const renderedItems = viewer.getInstance()?.getRenderedItems?.();
    if (pending.range && renderedItems) {
      if (!ensureRenderedRangeReady(viewer, renderedItems, pending, pending.range)) {
        return;
      }
    }
    const target = pending;
    pending = target.range && !target.settling ? { ...target, settling: true } : null;
    viewer.scrollTo(
      target.range
        ? { type: 'range', id: target.id, range: target.range, align: 'center' }
        : { type: 'item', id: target.id, align: 'start' },
    );
  };

  return {
    attach(next: FileRevealHandle | null) {
      const previous = viewer?.getInstance() ?? detachedInstance;
      if (next === null) {
        detachedInstance = previous;
      } else {
        const instance = next.getInstance();
        if (pending !== null && previous !== undefined && instance !== previous) {
          if (instance === undefined || next.getItem(pending.id) === undefined) {
            pending = null;
          } else {
            pending.positionedFile = false;
            pending.loadingFile = false;
          }
        }
        detachedInstance = undefined;
      }
      viewer = next;
      flush();
    },
    request(fileKey: string, range?: SelectedLineRange) {
      pending = { id: fileKey, ...(range ? { range } : {}) };
      flush();
    },
    cancel() {
      pending = null;
    },
    flush,
  };
}

export function useCodeViewFileReveal() {
  const [reveal] = useState(createCodeViewFileReveal);
  useEffect(() => reveal.flush());
  return reveal;
}
