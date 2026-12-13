import { type ChangeEvent, type KeyboardEvent, memo } from 'react';
import { ChevronsDownUp, ChevronsUpDown, ExternalLink, Search, X } from '../../icons';
import { Button } from '../button/button';
import { InputGroup } from '../input-group/input-group';
import { InputGroupAddon } from '../input-group/input-group-addon';
import { InputGroupInput } from '../input-group/input-group-input';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { WorkspaceFileTreeLabels } from './workspace-files-types';

export interface FileTreeHeaderProps {
  readonly filter: string;
  readonly loading: boolean;
  readonly hasDirectories: boolean;
  readonly allExpanded: boolean;
  readonly labels: WorkspaceFileTreeLabels;
  readonly onFilterChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onFilterKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onClearFilter: () => void;
  readonly onRefresh?: () => void;
  readonly onToggleAllDirectories?: () => void;
  readonly onOpenInEditor?: () => void;
}

export const FileTreeHeader = memo(function FileTreeHeader({
  filter,
  loading,
  hasDirectories,
  allExpanded,
  labels,
  onFilterChange,
  onFilterKeyDown,
  onClearFilter,
  onRefresh,
  onToggleAllDirectories,
  onOpenInEditor,
}: FileTreeHeaderProps) {
  const expandToggleLabel = allExpanded
    ? (labels.collapseAll ?? 'Collapse all folders')
    : (labels.expandAll ?? 'Expand all folders');

  return (
    <div className="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2">
      {onRefresh ? (
        <SharedTooltipTrigger label={labels.refresh ?? 'Refresh files'} side="bottom">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={labels.refresh ?? 'Refresh files'}
            onClick={onRefresh}
          >
            <RefreshIcon refreshing={loading} className="size-3.5" />
          </Button>
        </SharedTooltipTrigger>
      ) : null}
      <InputGroup variant="ghost" className="h-7 min-w-0 flex-1">
        <InputGroupAddon align="inline-start">
          <Search className="size-3.5 text-muted-foreground" aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          role="searchbox"
          size="sm"
          value={filter}
          onChange={onFilterChange}
          onKeyDown={onFilterKeyDown}
          placeholder={labels.filterPlaceholder}
          aria-label={labels.filterPlaceholder}
          spellCheck={false}
        />
        {filter ? (
          <InputGroupAddon align="inline-end">
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-micro"
              aria-label={labels.clearFilter ?? 'Clear search'}
              onClick={onClearFilter}
            >
              <X className="size-3" aria-hidden />
            </Button>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      {hasDirectories && onToggleAllDirectories ? (
        <SharedTooltipTrigger label={expandToggleLabel} side="bottom">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={expandToggleLabel}
            onClick={onToggleAllDirectories}
          >
            {allExpanded ? (
              <ChevronsDownUp className="size-3.5" aria-hidden />
            ) : (
              <ChevronsUpDown className="size-3.5" aria-hidden />
            )}
          </Button>
        </SharedTooltipTrigger>
      ) : null}
      {onOpenInEditor ? (
        <SharedTooltipTrigger label={labels.openInEditor} side="bottom">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={labels.openInEditor}
            onClick={onOpenInEditor}
          >
            <ExternalLink className="size-3.5" aria-hidden />
          </Button>
        </SharedTooltipTrigger>
      ) : null}
    </div>
  );
});
