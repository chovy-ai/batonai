import type {
  CodeReviewAnnotation,
  CodeReviewLineSide,
  CodeReviewToolbarLabels,
  ParsedCodeReviewFile,
} from '@batonai/ui/components';
import {
  isLineInFileDiff,
  isTestChangedFile,
  parseCodeReviewFiles,
  sortDiffFiles,
} from '@batonai/ui/components';
import type { IPullRequestDetailModel } from '../pull-request/pull-request.interface';
import type { PullRequestTranslator } from './pull-request-view-labels';

export function setPathPresence(
  current: ReadonlySet<string>,
  path: string,
  present: boolean,
): ReadonlySet<string> {
  if (current.has(path) === present) {
    return current;
  }
  const next = new Set(current);
  if (present) {
    next.add(path);
  } else {
    next.delete(path);
  }
  return next;
}

export function prepareCodeReviewFiles(
  rawFiles: IPullRequestDetailModel['files'],
  hideTestFiles: boolean,
): {
  readonly visibleFiles: readonly ParsedCodeReviewFile[];
  readonly renderableFiles: readonly ParsedCodeReviewFile[];
  readonly unavailableFiles: readonly ParsedCodeReviewFile[];
} {
  const parsed = sortDiffFiles(
    parseCodeReviewFiles(
      rawFiles.map((file) => ({
        path: file.filename,
        previousPath: file.previousFilename || undefined,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        patch: file.patch,
      })),
    ),
  );
  const visibleFiles = hideTestFiles
    ? parsed.filter((file) => !isTestChangedFile(file.path))
    : parsed;
  return {
    visibleFiles,
    renderableFiles: visibleFiles.filter((file) => Boolean(file.fileDiff)),
    unavailableFiles: visibleFiles.filter((file) => !file.fileDiff),
  };
}

export function buildCodeToolbarLabels(
  t: PullRequestTranslator,
  viewed: number,
  total: number,
  pendingCount: number,
): CodeReviewToolbarLabels {
  return {
    toggleTree: t('toggleFileTree'),
    unified: t('codeUnified'),
    split: t('codeSplit'),
    wrapLines: t('codeWrapLines'),
    expandAll: t('codeExpandAll'),
    collapseAll: t('codeCollapseAll'),
    hideTests: t('codeHideTests'),
    viewedProgress: t('viewedProgress', { viewed, total }),
    pendingComments: pendingCount > 0 ? t('codePendingCount', { count: pendingCount }) : undefined,
  };
}

export interface CodeLineAnchor {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
}

export interface CodeLineAnnotationPayload {
  readonly reviewThreads: readonly IPullRequestDetailModel['reviewThreads'][number][];
  readonly pendingComments: readonly IPullRequestDetailModel['pendingComments'][number][];
  readonly composing: boolean;
}

function normalizeReviewSide(side: string): CodeReviewLineSide {
  return side.toUpperCase() === 'LEFT' ? 'LEFT' : 'RIGHT';
}

export function buildCodeAnnotationsByPath(
  files: readonly ParsedCodeReviewFile[],
  detail: IPullRequestDetailModel,
  draftAnchor?: CodeLineAnchor,
): Map<string, CodeReviewAnnotation<CodeLineAnnotationPayload>[]> {
  const fileByPath = new Map(files.map((file) => [file.path, file]));
  const grouped = new Map<
    string,
    Map<
      string,
      {
        lineNumber: number;
        side: CodeReviewLineSide;
        reviewThreads: IPullRequestDetailModel['reviewThreads'][number][];
        pendingComments: IPullRequestDetailModel['pendingComments'][number][];
        composing: boolean;
      }
    >
  >();

  const ensureSlot = (path: string, lineNumber: number, side: CodeReviewLineSide) => {
    let byLine = grouped.get(path);
    if (!byLine) {
      byLine = new Map();
      grouped.set(path, byLine);
    }
    const key = `${side}:${lineNumber}`;
    let slot = byLine.get(key);
    if (!slot) {
      slot = { lineNumber, side, reviewThreads: [], pendingComments: [], composing: false };
      byLine.set(key, slot);
    }
    return slot;
  };

  for (const reviewThread of detail.reviewThreads) {
    const file = fileByPath.get(reviewThread.path);
    if (!file?.fileDiff || reviewThread.line <= 0) {
      continue;
    }
    const side = normalizeReviewSide(reviewThread.side);
    if (!isLineInFileDiff(file.fileDiff, reviewThread.line, side)) {
      continue;
    }
    ensureSlot(reviewThread.path, reviewThread.line, side).reviewThreads.push(reviewThread);
  }

  for (const pending of detail.pendingComments) {
    const file = fileByPath.get(pending.path);
    if (!file?.fileDiff || pending.line <= 0) {
      continue;
    }
    if (!isLineInFileDiff(file.fileDiff, pending.line, pending.side)) {
      continue;
    }
    ensureSlot(pending.path, pending.line, pending.side).pendingComments.push(pending);
  }

  if (draftAnchor && fileByPath.get(draftAnchor.path)?.fileDiff) {
    ensureSlot(draftAnchor.path, draftAnchor.lineNumber, draftAnchor.side).composing = true;
  }

  const result = new Map<string, CodeReviewAnnotation<CodeLineAnnotationPayload>[]>();
  for (const [path, byLine] of grouped.entries()) {
    result.set(
      path,
      [...byLine.values()].map((slot) => ({
        lineNumber: slot.lineNumber,
        side: slot.side,
        metadata: {
          reviewThreads: slot.reviewThreads,
          pendingComments: slot.pendingComments,
          composing: slot.composing,
        },
      })),
    );
  }
  return result;
}
