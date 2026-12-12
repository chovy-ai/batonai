import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronsUpDown, FileDiff, PanelLeft, WrapText } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import { Toggle as ToggleGroupItem } from '../toggle-group/toggle';
import { ToggleGroup } from '../toggle-group/toggle-group';
import { DiffFileCard } from './diff-file-card';
import type { DiffSurfaceLabels, DiffSurfaceProps } from './parse-unified-diff';
import { useDiffSurfaceState } from './use-diff-surface-state';

export type { DiffSurfaceLabels, DiffSurfaceProps };

export const DiffSurface = memo(function DiffSurface({
  files,
  loading = false,
  initialMode = 'unified',
  initialTreeOpen = false,
  labels,
  onRefresh,
  onCopyPath,
  onOpenFile,
}: DiffSurfaceProps) {
  const state = useDiffSurfaceState(files, initialMode, initialTreeOpen);

  const handleTreeSelect = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.fileId;
    if (id) {
      state.selectFile(id);
    }
  });

  const collapseLabel = state.allCollapsed ? labels.expandAll : labels.collapseAll;

  return (
    <div data-slot="diff-surface" className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border/60 px-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <SharedTooltipTrigger label={labels.toggleFileTree} side="bottom">
            <Toggle
              variant="ghost"
              size="xs"
              pressed={state.treeOpen}
              aria-label={labels.toggleFileTree}
              onPressedChange={state.setTreeOpen}
            >
              <PanelLeft className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
          <Badge variant="secondary" size="sm">
            {`${files.length}`}
          </Badge>
          {state.totals.additions > 0 ? (
            <span className="font-mono text-2xs text-diff-addition-foreground tabular-nums">
              {`+${state.totals.additions}`}
            </span>
          ) : null}
          {state.totals.deletions > 0 ? (
            <span className="font-mono text-2xs text-diff-deletion-foreground tabular-nums">
              {`-${state.totals.deletions}`}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ToggleGroup value={state.modeValue} onValueChange={state.handleModeChange}>
            <ToggleGroupItem value="unified">{labels.unifiedLabel}</ToggleGroupItem>
            <ToggleGroupItem value="split">{labels.splitLabel}</ToggleGroupItem>
          </ToggleGroup>
          <SharedTooltipTrigger label={labels.wordWrap} side="bottom">
            <Toggle
              variant="ghost"
              size="xs"
              pressed={state.wordWrap}
              aria-label={labels.wordWrap}
              onPressedChange={state.setWordWrap}
            >
              <WrapText className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={collapseLabel} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={collapseLabel}
              onClick={state.handleToggleCollapseAll}
            >
              <ChevronsUpDown className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          {onRefresh ? (
            <SharedTooltipTrigger label={labels.refresh} side="bottom">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={labels.refresh}
                onClick={onRefresh}
              >
                <RefreshIcon refreshing={loading} className="size-3.5" />
              </Button>
            </SharedTooltipTrigger>
          ) : null}
        </div>
      </div>

      {files.length === 0 ? (
        <Empty className="h-full">
          <EmptyTitle>{labels.emptyTitle}</EmptyTitle>
          <EmptyDescription>{labels.emptyDescription}</EmptyDescription>
        </Empty>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {state.treeOpen ? (
            <div className="w-48 shrink-0 overflow-y-auto border-r border-border/60 p-1.5">
              <ul aria-label="Changed files" className="flex flex-col gap-0.5">
                {files.map((file) => (
                  <li key={file.id}>
                    <button
                      type="button"
                      aria-current={state.selectedId === file.id ? 'true' : undefined}
                      data-file-id={file.id}
                      onClick={handleTreeSelect}
                      className={cn(
                        'flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-xs transition-colors',
                        state.selectedId === file.id
                          ? 'bg-accent font-medium text-foreground'
                          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                      )}
                    >
                      <FileDiff className="size-3 shrink-0" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">
                        {file.path.split('/').pop() ?? file.path}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-3">
            <div className="flex flex-col gap-2">
              {files.map((file) => (
                <DiffFileCard
                  key={file.id}
                  entry={file}
                  mode={state.mode}
                  wordWrap={state.wordWrap}
                  collapsed={Boolean(state.collapsedIds[file.id])}
                  labels={labels}
                  onToggleCollapsed={state.handleToggleCard}
                  onCopyPath={onCopyPath}
                  onOpenFile={onOpenFile}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
