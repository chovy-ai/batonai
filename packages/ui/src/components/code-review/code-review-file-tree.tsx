import { FileTree, useFileTree } from '@pierre/trees/react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronsDownUp, ChevronsUpDown } from '../../icons';
import { cn } from '../../lib/cn';
import { useTheme } from '../../theme/theme';
import { Button } from '../button/button';
import {
  buildCodeReviewGitStatus,
  type CodeReviewTreeEntry,
  collectTreeDirectoryPaths,
} from './code-review-file-tree-logic';
import { CODE_REVIEW_TREE_UNSAFE_CSS, createCodeReviewTreeStyle } from './code-review-tree-theme';

export interface CodeReviewFileTreeProps {
  readonly entries: readonly CodeReviewTreeEntry[];
  readonly selectedPath?: string;
  readonly headingLabel: string;
  readonly ariaLabel: string;
  readonly expandAllLabel: string;
  readonly collapseAllLabel: string;
  readonly viewedSummary?: string;
  readonly onSelectFile: (path: string) => void;
  readonly className?: string;
}

export const CodeReviewFileTree = memo(function CodeReviewFileTree({
  entries,
  selectedPath,
  headingLabel,
  ariaLabel,
  expandAllLabel,
  collapseAllLabel,
  viewedSummary,
  onSelectFile,
  className,
}: CodeReviewFileTreeProps) {
  const { resolvedTheme } = useTheme();
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const syncingRef = useRef(false);

  const paths = useMemo(() => entries.map((entry) => entry.path), [entries]);
  const pathSet = useMemo(() => new Set(paths), [paths]);
  const directoryPaths = useMemo(() => collectTreeDirectoryPaths(paths), [paths]);
  const gitStatus = useMemo(() => buildCodeReviewGitStatus(entries), [entries]);
  const treeStyle = useMemo(() => createCodeReviewTreeStyle(resolvedTheme), [resolvedTheme]);

  const handleSelectionChange = usePersistCallback((selectedPaths: readonly string[]) => {
    if (syncingRef.current) {
      return;
    }
    const target = selectedPaths.at(-1);
    if (target && pathSet.has(target)) {
      onSelectFile(target);
    }
  });

  const { model } = useFileTree({
    density: 'compact',
    flattenEmptyDirectories: true,
    initialExpansion: 'open',
    onSelectionChange: handleSelectionChange,
    paths: [],
    search: false,
    unsafeCSS: CODE_REVIEW_TREE_UNSAFE_CSS,
  });

  useEffect(() => {
    model.resetPaths(paths);
    model.setGitStatus(gitStatus);
    setFoldersExpanded(true);
  }, [gitStatus, model, paths]);

  useEffect(() => {
    if (!selectedPath || !pathSet.has(selectedPath)) {
      return;
    }
    const item = model.getItem(selectedPath);
    if (!item || item.isDirectory()) {
      return;
    }
    syncingRef.current = true;
    for (const current of model.getSelectedPaths()) {
      if (current !== selectedPath) {
        model.getItem(current)?.deselect();
      }
    }
    item.select();
    queueMicrotask(() => {
      syncingRef.current = false;
    });
  }, [model, pathSet, selectedPath]);

  const handleToggleFolders = usePersistCallback(() => {
    const nextExpanded = !foldersExpanded;
    for (const dirPath of directoryPaths) {
      const dir = model.getItem(dirPath);
      if (!dir) {
        continue;
      }
      if (nextExpanded && 'expand' in dir) {
        dir.expand();
      } else if (!nextExpanded && 'collapse' in dir) {
        dir.collapse();
      }
    }
    setFoldersExpanded(nextExpanded);
  });

  return (
    <aside
      className={cn(
        'flex min-h-0 w-60 shrink-0 flex-col border-r border-border bg-background',
        className,
      )}
    >
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-border px-2.5 text-xs text-muted-foreground">
        <span className="truncate font-medium text-foreground">{headingLabel}</span>
        <span className="ms-auto shrink-0 tabular-nums">{viewedSummary ?? entries.length}</span>
        {directoryPaths.length > 0 ? (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={foldersExpanded ? collapseAllLabel : expandAllLabel}
            onClick={handleToggleFolders}
          >
            {foldersExpanded ? (
              <ChevronsDownUp aria-hidden className="size-3.5" />
            ) : (
              <ChevronsUpDown aria-hidden className="size-3.5" />
            )}
          </Button>
        ) : null}
      </div>
      <FileTree
        model={model}
        aria-label={ariaLabel}
        className="min-h-0 flex-1 overflow-hidden"
        style={treeStyle}
      />
    </aside>
  );
});
