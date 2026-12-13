import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronsDownUp, ChevronsUpDown, FlaskConicalOff, FolderTree } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import { CodeReviewToolbarInlineControls } from './code-review-toolbar-inline-controls';
import { CodeReviewToolbarMenu } from './code-review-toolbar-menu';
import { CodeReviewToolbarMeta } from './code-review-toolbar-meta';

export interface CodeReviewToolbarLabels {
  readonly fileCount?: string;
  readonly hiddenTestFiles?: string;
  readonly viewedProgress: string;
  readonly viewedLocalHint?: string;
  readonly diffTruncatedWarning?: string;
  readonly diffOptions?: string;
  readonly diffLayout?: string;
  readonly hideWhitespace?: string;
  readonly showWhitespace?: string;
  readonly unified: string;
  readonly split: string;
  readonly wrapLines: string;
  readonly unwrapLines?: string;
  readonly expandAll: string;
  readonly collapseAll: string;
  readonly hideTests: string;
  readonly showTests?: string;
  readonly toggleTree: string;
  readonly showTree?: string;
  readonly hideTree?: string;
  readonly pendingComments?: string;
}

export interface CodeReviewToolbarProps {
  readonly diffStyle: 'unified' | 'split';
  readonly wrapLines: boolean;
  readonly ignoreWhitespace?: boolean;
  readonly hideTestFiles: boolean;
  readonly showFileTree: boolean;
  readonly allCollapsed: boolean;
  readonly fileCount?: number;
  readonly testFileCount?: number;
  readonly hiddenTestFileCount?: number;
  readonly diffTruncated?: boolean;
  readonly pendingCommentCount?: number;
  readonly labels: CodeReviewToolbarLabels;
  readonly onDiffStyleChange: (style: 'unified' | 'split') => void;
  readonly onToggleWrap: () => void;
  readonly onToggleIgnoreWhitespace?: () => void;
  readonly onToggleExpandAll: () => void;
  readonly onToggleHideTests: () => void;
  readonly onShowTestFiles?: () => void;
  readonly onToggleFileTree: () => void;
}

export const CodeReviewToolbar = memo(function CodeReviewToolbar({
  diffStyle,
  wrapLines,
  ignoreWhitespace = false,
  hideTestFiles,
  showFileTree,
  allCollapsed,
  fileCount = 1,
  testFileCount = 1,
  hiddenTestFileCount = 0,
  diffTruncated = false,
  labels,
  onDiffStyleChange,
  onToggleWrap,
  onToggleIgnoreWhitespace,
  onToggleExpandAll,
  onToggleHideTests,
  onShowTestFiles,
  onToggleFileTree,
}: CodeReviewToolbarProps) {
  const handleHideTestsPress = usePersistCallback(() => onToggleHideTests());
  const handleFileTreePress = usePersistCallback(() => onToggleFileTree());
  const handleShowTestsClick = usePersistCallback(() => {
    if (onShowTestFiles) {
      onShowTestFiles();
    } else if (hideTestFiles) {
      onToggleHideTests();
    }
  });

  const whitespaceLabel = ignoreWhitespace
    ? (labels.showWhitespace ?? labels.hideWhitespace ?? 'Show whitespace changes')
    : (labels.hideWhitespace ?? 'Hide whitespace changes');
  const wrapLabel = wrapLines ? (labels.unwrapLines ?? labels.wrapLines) : labels.wrapLines;
  const expandLabel = allCollapsed ? labels.expandAll : labels.collapseAll;
  const testsLabel = hideTestFiles ? (labels.showTests ?? labels.hideTests) : labels.hideTests;
  const treeLabel = showFileTree
    ? (labels.hideTree ?? labels.toggleTree)
    : (labels.showTree ?? labels.toggleTree);

  return (
    <div className="@container flex h-10 min-h-10 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-background px-4 text-xs text-muted-foreground">
      <CodeReviewToolbarMeta
        fileCount={fileCount}
        hiddenTestFileCount={hiddenTestFileCount}
        diffTruncated={diffTruncated}
        fileCountLabel={labels.fileCount}
        hiddenTestFilesLabel={labels.hiddenTestFiles}
        viewedProgressLabel={labels.viewedProgress}
        viewedLocalHint={labels.viewedLocalHint}
        diffTruncatedWarning={labels.diffTruncatedWarning}
        onShowTestFiles={handleShowTestsClick}
      />
      <div className="flex shrink-0 items-center gap-1">
        <CodeReviewToolbarMenu
          diffStyle={diffStyle}
          wrapLines={wrapLines}
          ignoreWhitespace={ignoreWhitespace}
          diffOptionsLabel={labels.diffOptions ?? 'Diff options'}
          hideWhitespaceLabel={labels.hideWhitespace ?? 'Hide whitespace changes'}
          wrapLinesLabel={labels.wrapLines}
          unifiedLabel={labels.unified}
          splitLabel={labels.split}
          onDiffStyleChange={onDiffStyleChange}
          onToggleWrap={onToggleWrap}
          onToggleIgnoreWhitespace={onToggleIgnoreWhitespace}
        />
        <CodeReviewToolbarInlineControls
          diffStyle={diffStyle}
          wrapLines={wrapLines}
          ignoreWhitespace={ignoreWhitespace}
          whitespaceLabel={whitespaceLabel}
          diffLayoutLabel={labels.diffLayout ?? 'Diff layout'}
          unifiedLabel={labels.unified}
          splitLabel={labels.split}
          wrapLabel={wrapLabel}
          onDiffStyleChange={onDiffStyleChange}
          onToggleWrap={onToggleWrap}
          onToggleIgnoreWhitespace={onToggleIgnoreWhitespace}
        />
        {fileCount > 0 ? (
          <SharedTooltipTrigger label={expandLabel}>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={expandLabel}
              onClick={onToggleExpandAll}
            >
              {allCollapsed ? (
                <ChevronsUpDown aria-hidden className="size-3.5" />
              ) : (
                <ChevronsDownUp aria-hidden className="size-3.5" />
              )}
            </Button>
          </SharedTooltipTrigger>
        ) : null}
        {testFileCount > 0 ? (
          <SharedTooltipTrigger label={testsLabel}>
            <Toggle
              aria-label={testsLabel}
              variant="ghost"
              size="sm"
              pressed={hideTestFiles}
              onPressedChange={handleHideTestsPress}
            >
              <FlaskConicalOff aria-hidden className="size-3.5" />
            </Toggle>
          </SharedTooltipTrigger>
        ) : null}
        {fileCount > 0 ? (
          <SharedTooltipTrigger label={treeLabel}>
            <Toggle
              aria-label={treeLabel}
              variant="ghost"
              size="sm"
              pressed={showFileTree}
              onPressedChange={handleFileTreePress}
            >
              <FolderTree aria-hidden className="size-3.5" />
            </Toggle>
          </SharedTooltipTrigger>
        ) : null}
      </div>
    </div>
  );
});
