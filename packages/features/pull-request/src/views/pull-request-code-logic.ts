import type {
  CodeReviewAnnotation,
  CodeReviewLineSide,
  CodeReviewToolbarLabels,
  InlineReviewThreadCardLabels,
  ParsedCodeReviewFile,
} from '@batonai/ui/components';
import {
  fileDiffContextNewLines,
  isLineInFileDiff,
  isTestChangedFile,
  parseCodeReviewFiles,
  sortDiffFiles,
} from '@batonai/ui/components';
import type { IPullRequestDetailModel } from '../pull-request/contract/pull-request.interface';
import type { PullRequestTranslator } from './pull-request-view-labels';

export interface CodeLineAnchor {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
}

// The diff viewer remounts annotations when a refresh re-keys a file, so draft text lives outside.
export const draftCommentTexts = new WeakMap<CodeLineAnchor, string>();

export interface CodeLineAnnotationPayload {
  readonly reviewThreads: readonly IPullRequestDetailModel['reviewThreads'][number][];
  readonly pendingComments: readonly IPullRequestDetailModel['pendingComments'][number][];
  readonly composing: boolean;
  readonly withheld?: boolean;
}

export interface PreparedCodeReviewFiles {
  readonly allFiles: readonly ParsedCodeReviewFile[];
  readonly visibleFiles: readonly ParsedCodeReviewFile[];
  readonly testFileCount: number;
  readonly hiddenTestFileCount: number;
}

export function prepareCodeReviewFiles(
  rawFiles: IPullRequestDetailModel['files'],
  hideTestFiles: boolean,
  unifiedDiff?: string,
  ignoreWhitespace = false,
): PreparedCodeReviewFiles {
  const allFiles = sortDiffFiles(
    parseCodeReviewFiles(
      rawFiles.map((file) => ({
        path: file.filename,
        previousPath: file.previousFilename || undefined,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        patch: file.patch,
      })),
      unifiedDiff,
      {
        ignoreWhitespace,
        compactPartialHunkOffsets: true,
        embedNoPatchFiles: true,
      },
    ),
  );
  const testFileCount = allFiles.filter((file) => isTestChangedFile(file.path)).length;
  const visibleFiles = hideTestFiles
    ? allFiles.filter((file) => !isTestChangedFile(file.path))
    : allFiles;
  const hiddenTestFileCount = hideTestFiles ? allFiles.length - visibleFiles.length : 0;
  return { allFiles, visibleFiles, testFileCount, hiddenTestFileCount };
}

export function buildCodeToolbarLabels(
  t: PullRequestTranslator,
  fileCount: number,
  hiddenTestFileCount: number,
  viewed: number,
  pendingCount: number,
): CodeReviewToolbarLabels {
  return {
    fileCount: t('codeFileCount', { count: fileCount }),
    hiddenTestFiles:
      hiddenTestFileCount > 0
        ? t('codeHiddenTestFiles', { count: hiddenTestFileCount })
        : undefined,
    viewedProgress: t('viewedProgress', { viewed, total: fileCount }),
    viewedLocalHint: t('codeViewedLocalHint'),
    diffTruncatedWarning: t('diffTruncatedNotice'),
    diffOptions: t('codeDiffOptions'),
    diffLayout: t('codeDiffLayout'),
    hideWhitespace: t('codeHideWhitespace'),
    showWhitespace: t('codeShowWhitespace'),
    unified: t('codeUnified'),
    split: t('codeSplit'),
    wrapLines: t('codeWrapLines'),
    unwrapLines: t('codeUnwrapLines'),
    expandAll: t('codeExpandAll'),
    collapseAll: t('codeCollapseAll'),
    hideTests: t('codeHideTests'),
    showTests: t('codeShowTests'),
    toggleTree: t('toggleFileTree'),
    showTree: t('codeShowTree'),
    hideTree: t('codeHideTree'),
    pendingComments: pendingCount > 0 ? t('codePendingCount', { count: pendingCount }) : undefined,
  };
}

export function buildInlineThreadLabels(t: PullRequestTranslator): InlineReviewThreadCardLabels {
  return {
    open: t('codeConversationOpen'),
    resolved: t('resolvedBadge'),
    outdated: t('outdatedBadge'),
    commentCount: (count: number) => t('codeConversationComments', { count }),
    resolve: t('resolveThread'),
    unresolve: t('unresolveThread'),
    replyAction: t('replyAction'),
    replyPlaceholder: t('replyPlaceholder'),
    cancel: t('cancel'),
  };
}

function normalizeReviewSide(side: string): CodeReviewLineSide {
  return side.toUpperCase() === 'LEFT' ? 'LEFT' : 'RIGHT';
}

export function buildCodeAnnotationsByPath(
  files: readonly ParsedCodeReviewFile[],
  detail: IPullRequestDetailModel,
  diffStyle: 'unified' | 'split',
  draftAnchor?: CodeLineAnchor,
): {
  readonly annotationsByPath: Map<string, CodeReviewAnnotation<CodeLineAnnotationPayload>[]>;
  readonly orphanThreads: readonly IPullRequestDetailModel['reviewThreads'][number][];
} {
  const fileByPath = new Map(files.map((file) => [file.path, file]));
  const contextMaps = new Map<string, Map<number, number>>();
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
        withheld: boolean;
      }
    >
  >();

  const resolveUnifiedSlot = (
    path: string,
    anchorLine: number,
    anchorSide: CodeReviewLineSide,
  ): { lineNumber: number; side: CodeReviewLineSide } => {
    if (anchorSide !== 'LEFT' || diffStyle === 'split') {
      return { lineNumber: anchorLine, side: anchorSide };
    }
    const file = fileByPath.get(path);
    if (!file?.fileDiff) {
      return { lineNumber: anchorLine, side: anchorSide };
    }
    let map = contextMaps.get(path);
    if (!map) {
      map = fileDiffContextNewLines(file.fileDiff);
      contextMaps.set(path, map);
    }
    const mappedRight = map.get(anchorLine);
    return mappedRight === undefined
      ? { lineNumber: anchorLine, side: anchorSide }
      : { lineNumber: mappedRight, side: 'RIGHT' };
  };

  const ensureSlot = (
    path: string,
    lineNumber: number,
    side: CodeReviewLineSide,
    skipUnifiedMap = false,
  ) => {
    const resolved = skipUnifiedMap
      ? { lineNumber, side }
      : resolveUnifiedSlot(path, lineNumber, side);
    let byLine = grouped.get(path);
    if (!byLine) {
      byLine = new Map();
      grouped.set(path, byLine);
    }
    const key = `${resolved.side}:${resolved.lineNumber}`;
    let slot = byLine.get(key);
    if (!slot) {
      slot = {
        lineNumber: resolved.lineNumber,
        side: resolved.side,
        reviewThreads: [],
        pendingComments: [],
        composing: false,
        withheld: false,
      };
      byLine.set(key, slot);
    }
    return slot;
  };

  const orphanThreads: IPullRequestDetailModel['reviewThreads'][number][] = [];
  for (const reviewThread of detail.reviewThreads) {
    const file = fileByPath.get(reviewThread.path);
    const diffForCheck = file?.sourceFileDiff ?? file?.fileDiff;
    const side = normalizeReviewSide(reviewThread.side);
    if (
      !file?.hasPatch ||
      !diffForCheck ||
      reviewThread.line <= 0 ||
      !isLineInFileDiff(diffForCheck, reviewThread.line, side)
    ) {
      orphanThreads.push(reviewThread);
      continue;
    }
    ensureSlot(reviewThread.path, reviewThread.line, side).reviewThreads.push(reviewThread);
  }

  for (const pending of detail.pendingComments) {
    const file = fileByPath.get(pending.path);
    const diffForCheck = file?.sourceFileDiff ?? file?.fileDiff;
    if (
      !file?.hasPatch ||
      !diffForCheck ||
      pending.line <= 0 ||
      !isLineInFileDiff(diffForCheck, pending.line, pending.side)
    ) {
      continue;
    }
    ensureSlot(pending.path, pending.line, pending.side).pendingComments.push(pending);
  }

  if (draftAnchor && fileByPath.get(draftAnchor.path)?.hasPatch) {
    ensureSlot(draftAnchor.path, draftAnchor.lineNumber, draftAnchor.side).composing = true;
  }

  for (const file of files) {
    if (!file.hasPatch) {
      ensureSlot(file.path, 0, 'RIGHT', true).withheld = true;
    }
  }

  const annotationsByPath = new Map<string, CodeReviewAnnotation<CodeLineAnnotationPayload>[]>();
  for (const [path, byLine] of grouped.entries()) {
    annotationsByPath.set(
      path,
      [...byLine.values()].map((slot) => ({
        lineNumber: slot.lineNumber,
        side: slot.side,
        versionKey: `${slot.withheld ? 'w' : ''}:${slot.composing ? 'd' : ''}:${slot.pendingComments
          .map((c) => `${c.id}:${c.body}`)
          .join(',')}:${slot.reviewThreads
          .map(
            (th) =>
              `${th.nativeRef}:${th.isResolved ? 'r' : ''}:${th.isOutdated ? 'o' : ''}:${th.comments
                .map((c) => `${c.id}:${c.body}`)
                .join(';')}`,
          )
          .join(',')}`,
        metadata: {
          reviewThreads: slot.reviewThreads,
          pendingComments: slot.pendingComments,
          composing: slot.composing,
          withheld: slot.withheld,
        },
      })),
    );
  }
  return { annotationsByPath, orphanThreads };
}
