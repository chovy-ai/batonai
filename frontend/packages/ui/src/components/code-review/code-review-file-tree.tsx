import { FileTree, useFileTree } from '@pierre/trees/react';
import {
  type MouseEvent,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronsDownUp, ChevronsUpDown } from '../../icons';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/theme';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  areAllDirectoriesExpanded,
  buildCodeReviewGitStatus,
  type CodeReviewFileTreeProps,
  collectTreeDirectoryPaths,
  diffFileTreeModel,
  type PresentedDiffFileTree,
  setAllDirectoriesExpanded,
  subscribeOncePerTask,
} from './code-review-file-tree-logic';
import {
  createTreeOrdering,
  findRepeatedSelectedTreePath,
  rememberCollapsedTreeDirectories,
  selectTreeModelPath,
  syncTreePaths,
} from './code-review-file-tree-sync';
import {
  CODE_REVIEW_TREE_UNSAFE_CSS,
  createCodeReviewTreeStyle,
  titleClippedPierreTreeRow,
} from './code-review-tree-theme';
import { diffFileTreePositions } from './diff-file-order';

export type { CodeReviewFileTreeProps };

export const CodeReviewFileTree = memo(function CodeReviewFileTree({
  entries,
  selectedPath,
  expansionKey,
  headingLabel,
  ariaLabel,
  expandAllLabel,
  collapseAllLabel,
  viewedSummary,
  headerAccessory,
  footer,
  onSelectFile,
  className,
}: CodeReviewFileTreeProps) {
  const { resolvedTheme } = useTheme();
  const syncingRef = useRef(false);
  const mountedRef = useRef<PresentedDiffFileTree | null>(null);
  const appliedRef = useRef<{ readonly key: string; readonly paths: ReadonlySet<string> } | null>(
    null,
  );
  const setSyncing = usePersistCallback((syncing: boolean) => {
    syncingRef.current = syncing;
  });

  const rawPaths = useMemo(() => entries.map((entry) => entry.path), [entries]);
  const presented = useMemo(() => diffFileTreeModel(rawPaths), [rawPaths]);
  const modelPaths = presented.paths;
  const directoryPaths = useMemo(() => collectTreeDirectoryPaths(modelPaths), [modelPaths]);
  const positions = useMemo(() => diffFileTreePositions(modelPaths), [modelPaths]);
  const gitStatus = useMemo(
    () => buildCodeReviewGitStatus(entries, presented.modelPath),
    [entries, presented],
  );
  const treeStyle = useMemo(() => createCodeReviewTreeStyle(resolvedTheme), [resolvedTheme]);
  const [ordering] = useState(createTreeOrdering);

  const handleSelectionChange = usePersistCallback((selectedPaths: readonly string[]) => {
    if (syncingRef.current) {
      return;
    }
    const modelPath = selectedPaths.at(-1);
    if (modelPath && modelPaths.includes(modelPath)) {
      onSelectFile(presented.selectionPath(modelPath));
    }
  });

  const { model } = useFileTree({
    density: 'compact',
    flattenEmptyDirectories: true,
    initialExpansion: 'open',
    icons: presented.icons,
    onSelectionChange: handleSelectionChange,
    paths: [],
    search: false,
    sort: ordering.sort,
    unsafeCSS: CODE_REVIEW_TREE_UNSAFE_CSS,
  });

  const rememberCollapsed = usePersistCallback(() => {
    rememberCollapsedTreeDirectories(model, expansionKey, appliedRef.current);
  });
  useEffect(() => subscribeOncePerTask(model, rememberCollapsed), [model]);

  const subscribeExpansion = usePersistCallback((listener: () => void) =>
    subscribeOncePerTask(model, listener),
  );
  const allDirectoriesExpanded = useSyncExternalStore(subscribeExpansion, () =>
    areAllDirectoriesExpanded(model, directoryPaths),
  );

  useEffect(() => {
    model.setIcons(presented.icons);
  }, [model, presented.icons]);

  useEffect(() => {
    ordering.update(positions);
    const result = syncTreePaths({
      model,
      presented,
      directoryPaths,
      expansionKey,
      mounted: mountedRef.current,
      applied: appliedRef.current,
      setSyncingSelection: setSyncing,
    });
    mountedRef.current = result.nextMounted;
    appliedRef.current = result.nextApplied;
  }, [directoryPaths, expansionKey, model, ordering, positions, presented]);

  useEffect(() => {
    model.setGitStatus(gitStatus);
  }, [gitStatus, model]);

  useEffect(() => {
    if (selectedPath) {
      selectTreeModelPath(model, presented.modelPath(selectedPath), setSyncing);
    }
  }, [model, presented, selectedPath]);

  const handleToggleFolders = usePersistCallback(() =>
    setAllDirectoriesExpanded(model, directoryPaths, !allDirectoriesExpanded),
  );
  const handleTreeClickCapture = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const repeatedPath = findRepeatedSelectedTreePath(model, modelPaths, event);
    if (repeatedPath) {
      onSelectFile(presented.selectionPath(repeatedPath));
    }
  });
  const toggleLabel = allDirectoriesExpanded ? collapseAllLabel : expandAllLabel;

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col bg-background', className)}>
      <div className="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2 text-xs text-muted-foreground">
        <span className="truncate px-1 font-medium text-foreground">{headingLabel}</span>
        <span className="ms-auto shrink-0 tabular-nums">{viewedSummary ?? entries.length}</span>
        {headerAccessory}
        {directoryPaths.length > 0 ? (
          <SharedTooltipTrigger label={toggleLabel}>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={toggleLabel}
              onClick={handleToggleFolders}
            >
              {allDirectoriesExpanded ? (
                <ChevronsDownUp aria-hidden className="size-3.5" />
              ) : (
                <ChevronsUpDown aria-hidden className="size-3.5" />
              )}
            </Button>
          </SharedTooltipTrigger>
        ) : null}
      </div>
      <FileTree
        model={model}
        aria-label={ariaLabel}
        onClickCapture={handleTreeClickCapture}
        onPointerOver={titleClippedPierreTreeRow}
        className="min-h-0 flex-1 overflow-hidden"
        style={treeStyle}
      />
      {footer}
    </div>
  );
});
