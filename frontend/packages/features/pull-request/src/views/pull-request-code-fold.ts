import { usePersistCallback } from '@batonai/ui';
import {
  buildCodeReviewTreeEntries,
  type CodeReviewLineSide,
  type CodeReviewSelectedLineRange,
  type CodeReviewSelectedLines,
  type CodeReviewViewHandle,
  getFileViewedRange,
  isTestChangedFile,
  type ParsedCodeReviewFile,
} from '@batonai/ui/components';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import {
  buildCodeAnnotationsByPath,
  buildCodeToolbarLabels,
  buildInlineThreadLabels,
  type CodeLineAnchor,
  prepareCodeReviewFiles,
} from './pull-request-code-logic';
import type { PullRequestTranslator } from './pull-request-view-labels';

export type DiffFoldOverride = 'expanded' | 'folded' | null;

/** The reader's own fold choice per file. It is absolute, so a Viewed mark loading later keeps it. */
export type FileDiffFoldChoices = ReadonlyMap<string, boolean>;

export function isFileDiffCollapsed(
  fileKey: string,
  foldOverride: DiffFoldOverride,
  choices: FileDiffFoldChoices,
  viewed = false,
): boolean {
  return choices.get(fileKey) ?? (foldOverride === null ? viewed : foldOverride === 'folded');
}

export function withFileDiffFold(
  choices: FileDiffFoldChoices,
  fileKey: string,
  collapsed: boolean | undefined,
): FileDiffFoldChoices {
  if (choices.get(fileKey) === collapsed) {
    return choices;
  }
  const next = new Map(choices);
  if (collapsed === undefined) {
    next.delete(fileKey);
  } else {
    next.set(fileKey, collapsed);
  }
  return next;
}

export interface DiffFoldGroup {
  readonly override: DiffFoldOverride;
  readonly choices: FileDiffFoldChoices;
}

/** Test files keep their own group, so a bulk fold while they are hidden leaves them untouched. */
export interface PullRequestDiffFolds {
  readonly source: DiffFoldGroup;
  readonly test: DiffFoldGroup;
}

const EMPTY_GROUP: DiffFoldGroup = { override: null, choices: new Map() };

export const EMPTY_PULL_REQUEST_DIFF_FOLDS: PullRequestDiffFolds = {
  source: EMPTY_GROUP,
  test: EMPTY_GROUP,
};

export function withPullRequestDiffFold(
  folds: PullRequestDiffFolds,
  isTest: boolean,
  update: (choices: FileDiffFoldChoices) => FileDiffFoldChoices,
): PullRequestDiffFolds {
  const group = isTest ? folds.test : folds.source;
  const choices = update(group.choices);
  if (choices === group.choices) {
    return folds;
  }
  return { ...folds, [isTest ? 'test' : 'source']: { ...group, choices } };
}

/**
 * Expand or fold every visible file. While test files are hidden, only the tests still shown
 * follow; the rest keep their choices and fallback.
 */
export function foldAllPullRequestDiffs(
  folds: PullRequestDiffFolds,
  override: NonNullable<DiffFoldOverride>,
  hiddenTests: { readonly shownKeys: readonly string[] } | null,
): PullRequestDiffFolds {
  const all: DiffFoldGroup = { override, choices: new Map() };
  if (hiddenTests === null) {
    return { source: all, test: all };
  }
  return {
    source: all,
    test: {
      ...folds.test,
      choices: hiddenTests.shownKeys.reduce(
        (choices, key) => withFileDiffFold(choices, key, override === 'folded'),
        folds.test.choices,
      ),
    },
  };
}

// Session-only cache keyed by prKey so switching PRs preserves per-PR fold decisions.
const foldsByPrKey = new Map<string, PullRequestDiffFolds>();

export function readPullRequestDiffFolds(prKey: string): PullRequestDiffFolds {
  return foldsByPrKey.get(prKey) ?? EMPTY_PULL_REQUEST_DIFF_FOLDS;
}

export function writePullRequestDiffFolds(prKey: string, folds: PullRequestDiffFolds): void {
  foldsByPrKey.set(prKey, folds);
}

export function computeCollapsedPaths(
  files: readonly ParsedCodeReviewFile[],
  folds: PullRequestDiffFolds,
  viewedSet: ReadonlySet<string>,
): ReadonlySet<string> {
  const collapsed = new Set<string>();
  for (const file of files) {
    const group = isTestChangedFile(file.path) ? folds.test : folds.source;
    if (
      isFileDiffCollapsed(file.foldKey, group.override, group.choices, viewedSet.has(file.path))
    ) {
      collapsed.add(file.path);
    }
  }
  return collapsed;
}

export function usePullRequestCodeTabState(service: IPullRequestService, t: PullRequestTranslator) {
  const { activeDetail: detail, layout } = service.model;
  const prKey = detail?.prKey ?? '';
  const viewerRef = useRef<CodeReviewViewHandle | null>(null);

  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string | undefined>(undefined);
  const [selectedLines, setSelectedLines] = useState<CodeReviewSelectedLines | null>(null);
  const [draftAnchor, setDraftAnchor] = useState<CodeLineAnchor | undefined>(undefined);
  const [lastViewedPath, setLastViewedPath] = useState<string | null>(null);
  const [folds, setFoldsState] = useState<PullRequestDiffFolds>(() =>
    readPullRequestDiffFolds(prKey),
  );

  useEffect(() => {
    setFoldsState(readPullRequestDiffFolds(prKey));
    setDraftAnchor(undefined);
    setSelectedLines(null);
    setSelectedPath(undefined);
    setLastViewedPath(null);
  }, [prKey]);

  const setFolds = usePersistCallback(
    (updater: (current: PullRequestDiffFolds) => PullRequestDiffFolds) => {
      setFoldsState((current) => {
        const next = updater(current);
        if (prKey) {
          writePullRequestDiffFolds(prKey, next);
        }
        return next;
      });
    },
  );

  const rawFiles = detail?.files ?? [];
  const { visibleFiles, testFileCount, hiddenTestFileCount } = useMemo(
    () =>
      prepareCodeReviewFiles(rawFiles, layout.hideTestFiles, detail?.unifiedDiff, ignoreWhitespace),
    [detail?.unifiedDiff, ignoreWhitespace, layout.hideTestFiles, rawFiles],
  );
  const viewedSet = useMemo(() => new Set(detail?.viewedPaths ?? []), [detail?.viewedPaths]);
  const collapsedPaths = useMemo(
    () => computeCollapsedPaths(visibleFiles, folds, viewedSet),
    [folds, viewedSet, visibleFiles],
  );
  const treeEntries = useMemo(
    () => buildCodeReviewTreeEntries(visibleFiles, viewedSet),
    [viewedSet, visibleFiles],
  );
  const { annotationsByPath, orphanThreads } = useMemo(
    () =>
      detail
        ? buildCodeAnnotationsByPath(visibleFiles, detail, layout.diffViewMode, draftAnchor)
        : { annotationsByPath: undefined, orphanThreads: [] },
    [detail, draftAnchor, layout.diffViewMode, visibleFiles],
  );

  const fileByPath = useMemo(() => new Map(visibleFiles.map((f) => [f.path, f])), [visibleFiles]);
  const allCollapsed =
    visibleFiles.length > 0 && visibleFiles.every((file) => collapsedPaths.has(file.path));
  const pendingCount = detail?.pendingComments.length ?? 0;
  const visibleViewedCount = useMemo(
    () => visibleFiles.filter((file) => viewedSet.has(file.path)).length,
    [viewedSet, visibleFiles],
  );
  const toolbarLabels = useMemo(
    () =>
      buildCodeToolbarLabels(
        t,
        visibleFiles.length,
        hiddenTestFileCount,
        visibleViewedCount,
        pendingCount,
      ),
    [hiddenTestFileCount, pendingCount, t, visibleFiles.length, visibleViewedCount],
  );
  const threadLabels = useMemo(() => buildInlineThreadLabels(t), [t]);

  const onDiffStyleChange = usePersistCallback((diffViewMode: 'unified' | 'split') =>
    service.updateLayout({ diffViewMode }),
  );
  const onToggleWrap = usePersistCallback(() =>
    service.updateLayout({ diffWrapLines: !layout.diffWrapLines }),
  );
  const onToggleIgnoreWhitespace = usePersistCallback(() => {
    setIgnoreWhitespace((current) => !current);
    setDraftAnchor(undefined);
    setSelectedLines(null);
  });
  const onToggleHideTests = usePersistCallback(() =>
    service.updateLayout({ hideTestFiles: !layout.hideTestFiles }),
  );
  const onShowTestFiles = usePersistCallback(() => service.updateLayout({ hideTestFiles: false }));
  const onToggleFileTree = usePersistCallback(() =>
    service.updateLayout({ fileTreeOpen: !layout.fileTreeOpen }),
  );
  const onFileTreeWidthChange = usePersistCallback((fileTreeWidth: number) =>
    service.updateLayout({ fileTreeWidth }),
  );
  const onToggleExpandAll = usePersistCallback(() => {
    const shownKeys = visibleFiles
      .filter((file) => isTestChangedFile(file.path))
      .map((file) => file.foldKey);
    viewerRef.current?.discardScrollRestore?.();
    setFolds((current) =>
      foldAllPullRequestDiffs(
        current,
        allCollapsed ? 'expanded' : 'folded',
        layout.hideTestFiles ? { shownKeys } : null,
      ),
    );
  });
  const onToggleFileCollapse = usePersistCallback((path: string) => {
    const file = fileByPath.get(path);
    if (!file) {
      return;
    }
    const isTest = isTestChangedFile(path);
    const group = isTest ? folds.test : folds.source;
    const viewed = viewedSet.has(path);
    setFolds((current) =>
      withPullRequestDiffFold(current, isTest, (choices) =>
        withFileDiffFold(
          choices,
          file.foldKey,
          !isFileDiffCollapsed(file.foldKey, group.override, choices, viewed),
        ),
      ),
    );
  });
  const onSelectFile = usePersistCallback((path: string) => {
    const file = fileByPath.get(path);
    setSelectedPath(path);
    if (file) {
      setFolds((current) =>
        withPullRequestDiffFold(current, isTestChangedFile(path), (choices) =>
          withFileDiffFold(choices, file.foldKey, false),
        ),
      );
    }
    viewerRef.current?.scrollToFile(path);
  });
  const onToggleViewed = usePersistCallback(
    (path: string, viewed: boolean, extendRange: boolean) => {
      const range = getFileViewedRange(visibleFiles, path, extendRange ? lastViewedPath : null);
      setLastViewedPath(path);
      for (const file of range) {
        service.setFileViewed(file.path, viewed);
        const isTest = isTestChangedFile(file.path);
        const collapsed =
          (isTest ? folds.test : folds.source).override === null ? undefined : viewed;
        setFolds((current) =>
          withPullRequestDiffFold(current, isTest, (choices) =>
            withFileDiffFold(choices, file.foldKey, collapsed),
          ),
        );
      }
    },
  );
  const onStartComment = usePersistCallback(
    (path: string, range: CodeReviewSelectedLineRange | null) => {
      if (!range || !fileByPath.get(path)?.hasPatch) {
        return;
      }
      const side: CodeReviewLineSide = range.endSide ?? range.side ?? 'RIGHT';
      setSelectedLines({ path, range });
      setDraftAnchor({ path, lineNumber: range.end, side });
    },
  );
  const onSubmitDraft = usePersistCallback(
    (path: string, lineNumber: number, side: CodeReviewLineSide, body: string) => {
      service.addPendingComment(path, lineNumber, side, body);
      setDraftAnchor(undefined);
      setSelectedLines(null);
    },
  );
  const onCancelDraft = usePersistCallback(() => {
    setDraftAnchor(undefined);
    setSelectedLines(null);
  });
  const onRetry = usePersistCallback(() => void service.refreshDetail());
  const onReplyThread = usePersistCallback((nativeRef: string, body: string) =>
    service.replyToReviewThread(nativeRef, body),
  );
  const onToggleThreadResolved = usePersistCallback((nativeRef: string, resolved: boolean) =>
    service.setReviewThreadResolved(nativeRef, resolved),
  );
  const orphanCountLabel = usePersistCallback((count: number) => t('codeOrphanCount', { count }));
  const orphanLineLabel = usePersistCallback((line: number) => t('codeOrphanLine', { line }));

  const viewedContext = useMemo(
    () => ({
      enabled: true,
      isViewed: (path: string) => viewedSet.has(path),
      label: t('codeViewed'),
      onToggleViewed,
    }),
    [t, viewedSet],
  );

  return {
    detail,
    layout,
    prKey,
    viewerRef,
    rawFiles,
    visibleFiles,
    fileByPath,
    testFileCount,
    hiddenTestFileCount,
    viewedSet,
    collapsedPaths,
    treeEntries,
    annotationsByPath,
    orphanThreads,
    allCollapsed,
    pendingCount,
    ignoreWhitespace,
    selectedPath,
    selectedLines,
    setSelectedLines,
    draftAnchor,
    toolbarLabels,
    threadLabels,
    viewedContext,
    onDiffStyleChange,
    onToggleWrap,
    onToggleIgnoreWhitespace,
    onToggleHideTests,
    onShowTestFiles,
    onToggleFileTree,
    onFileTreeWidthChange,
    onToggleExpandAll,
    onToggleFileCollapse,
    onSelectFile,
    onStartComment,
    onSubmitDraft,
    onCancelDraft,
    onRetry,
    onReplyThread,
    onToggleThreadResolved,
    orphanCountLabel,
    orphanLineLabel,
  };
}
