import { memo } from 'react';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  FlaskConicalOff,
  FolderTree,
  Pilcrow,
  Rows3,
  TextWrap,
} from '../../icons';
import { Button } from '../button/button';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import { Toggle as ToggleGroupItem } from '../toggle-group/toggle';
import { ToggleGroup } from '../toggle-group/toggle-group';
import type { DiffSurfaceLabels } from './parse-unified-diff';

export interface DiffSurfaceHeaderProps {
  readonly fileCount: number;
  readonly testFileCount: number;
  readonly additions: number;
  readonly deletions: number;
  readonly loading: boolean;
  readonly modeValue: readonly string[];
  readonly wordWrap: boolean;
  readonly ignoreWhitespace: boolean;
  readonly hideTestFiles: boolean;
  readonly treeOpen: boolean;
  readonly allCollapsed: boolean;
  readonly labels: DiffSurfaceLabels;
  readonly onRefresh?: () => void;
  readonly onModeChange: (values: readonly string[]) => void;
  readonly onWordWrapChange: (pressed: boolean) => void;
  readonly onIgnoreWhitespaceChange: (pressed: boolean) => void;
  readonly onHideTestFilesChange: (pressed: boolean) => void;
  readonly onTreeOpenChange: (pressed: boolean) => void;
  readonly onToggleCollapseAll: () => void;
}

export const DiffSurfaceHeader = memo(function DiffSurfaceHeader({
  fileCount,
  testFileCount,
  additions,
  deletions,
  loading,
  modeValue,
  wordWrap,
  ignoreWhitespace,
  hideTestFiles,
  treeOpen,
  allCollapsed,
  labels,
  onRefresh,
  onModeChange,
  onWordWrapChange,
  onIgnoreWhitespaceChange,
  onHideTestFilesChange,
  onTreeOpenChange,
  onToggleCollapseAll,
}: DiffSurfaceHeaderProps) {
  const collapseLabel = allCollapsed ? labels.expandAll : labels.collapseAll;
  const whitespaceLabel = ignoreWhitespace
    ? (labels.showWhitespace ?? 'Show whitespace changes')
    : (labels.hideWhitespace ?? 'Hide whitespace changes');
  const testsLabel = hideTestFiles
    ? (labels.showTests ?? 'Show test files')
    : (labels.hideTests ?? 'Hide test files');

  return (
    <div className="flex h-10 min-h-10 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-background px-2">
      <div className="flex min-w-0 items-center gap-1.5 px-1">
        <span className="truncate text-xs font-medium text-foreground">
          {labels.scopeLabel ?? 'Changes'}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">{fileCount}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {fileCount > 0 ? (
          <span className="mr-1 flex items-center gap-1 font-mono text-2xs tabular-nums">
            <span className="text-diff-addition-foreground">{`+${additions}`}</span>
            <span className="text-diff-deletion-foreground">{`-${deletions}`}</span>
          </span>
        ) : null}
        {onRefresh ? (
          <SharedTooltipTrigger label={labels.refresh} side="bottom">
            <Button variant="ghost" size="icon-sm" aria-label={labels.refresh} onClick={onRefresh}>
              <RefreshIcon refreshing={loading} className="size-3.5" />
            </Button>
          </SharedTooltipTrigger>
        ) : null}
        {fileCount > 0 ? (
          <SharedTooltipTrigger label={collapseLabel} side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={collapseLabel}
              onClick={onToggleCollapseAll}
            >
              {allCollapsed ? (
                <ChevronsUpDown className="size-3.5" aria-hidden />
              ) : (
                <ChevronsDownUp className="size-3.5" aria-hidden />
              )}
            </Button>
          </SharedTooltipTrigger>
        ) : null}
        <ToggleGroup
          aria-label="Diff layout"
          variant="segmented"
          value={modeValue}
          onValueChange={onModeChange}
        >
          <ToggleGroupItem value="unified" aria-label={labels.unifiedLabel}>
            <Rows3 className="size-3.5" aria-hidden />
          </ToggleGroupItem>
          <ToggleGroupItem value="split" aria-label={labels.splitLabel}>
            <Columns2 className="size-3.5" aria-hidden />
          </ToggleGroupItem>
        </ToggleGroup>
        <SharedTooltipTrigger label={labels.wordWrap} side="bottom">
          <Toggle
            variant="ghost"
            size="sm"
            pressed={wordWrap}
            aria-label={labels.wordWrap}
            onPressedChange={onWordWrapChange}
          >
            <TextWrap className="size-3.5" aria-hidden />
          </Toggle>
        </SharedTooltipTrigger>
        <SharedTooltipTrigger label={whitespaceLabel} side="bottom">
          <Toggle
            variant="ghost"
            size="sm"
            pressed={ignoreWhitespace}
            aria-label={whitespaceLabel}
            onPressedChange={onIgnoreWhitespaceChange}
          >
            <Pilcrow className="size-3.5" aria-hidden />
          </Toggle>
        </SharedTooltipTrigger>
        {testFileCount > 0 ? (
          <SharedTooltipTrigger label={testsLabel} side="bottom">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={hideTestFiles}
              aria-label={testsLabel}
              onPressedChange={onHideTestFilesChange}
            >
              <FlaskConicalOff className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
        ) : null}
        {fileCount > 0 ? (
          <SharedTooltipTrigger label={labels.toggleFileTree} side="bottom">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={treeOpen}
              aria-label={labels.toggleFileTree}
              onPressedChange={onTreeOpenChange}
            >
              <FolderTree className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
        ) : null}
      </div>
    </div>
  );
});
