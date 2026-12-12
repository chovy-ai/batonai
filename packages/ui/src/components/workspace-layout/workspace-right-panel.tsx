import { type MouseEvent, memo, type PointerEvent, type ReactNode } from 'react';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { useResizeDrag } from '../../hooks/use-resize-drag';
import { FileDiff, Files, Globe2, ListTree, Maximize2, Minimize2, Terminal, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';
import { Sheet } from '../sheet/sheet';
import { SheetPopup } from '../sheet/sheet-popup';

export type WorkspaceRightPanelTab = 'subtasks' | 'diff' | 'files' | 'preview' | 'terminal';

export interface WorkspaceRightPanelLabels {
  readonly subtasks: string;
  readonly diff: string;
  readonly files: string;
  readonly preview: string;
  readonly terminal: string;
  readonly close: string;
  readonly maximize: string;
  readonly restore: string;
  readonly resize: string;
  readonly placeholderTitle: string;
  readonly placeholderDescription: string;
}

export interface WorkspaceRightPanelProps {
  readonly open: boolean;
  readonly activeTab: WorkspaceRightPanelTab;
  readonly width: number;
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly maximized?: boolean;
  readonly labels: WorkspaceRightPanelLabels;
  readonly onSelectTab: (tab: WorkspaceRightPanelTab) => void;
  readonly onClose: () => void;
  readonly onWidthChange: (width: number) => void;
  readonly onToggleMaximized: () => void;
  readonly subtasksContent?: ReactNode;
}

const TAB_ITEMS: ReadonlyArray<{
  readonly id: WorkspaceRightPanelTab;
  readonly icon: typeof ListTree;
}> = [
  { id: 'subtasks', icon: ListTree },
  { id: 'diff', icon: FileDiff },
  { id: 'files', icon: Files },
  { id: 'preview', icon: Globe2 },
  { id: 'terminal', icon: Terminal },
];

export const WorkspaceRightPanel = memo(function WorkspaceRightPanel({
  open,
  activeTab,
  width,
  minWidth = 360,
  maxWidth = 960,
  maximized = false,
  labels,
  onSelectTab,
  onClose,
  onWidthChange,
  onToggleMaximized,
  subtasksContent,
}: WorkspaceRightPanelProps) {
  const isCompact = useMediaQuery({ max: 980 });

  const startResize = usePersistCallback((_event: PointerEvent<HTMLButtonElement>) => ({
    width,
    edge: 'left' as const,
    bounds: { min: minWidth, max: maxWidth },
    resize: (clamped: number) => {
      onWidthChange(clamped);
      return clamped;
    },
    finish: (finalWidth: number) => {
      onWidthChange(finalWidth);
    },
  }));
  const drag = useResizeDrag(startResize);

  const handleSheetOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      onClose();
    }
  });

  const handleTabClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const tab = event.currentTarget.dataset.tab as WorkspaceRightPanelTab | undefined;
    if (tab) {
      onSelectTab(tab);
    }
  });

  const panelBody = (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <div className="baton-drag-region flex h-(--baton-workspace-topbar-height) shrink-0 items-center justify-between gap-2 border-b border-border/60 px-2">
        <div role="tablist" className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
          {TAB_ITEMS.map(({ id, icon: Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                data-tab={id}
                aria-selected={selected}
                onClick={handleTabClick}
                className={cn(
                  'inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors',
                  selected
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden />
                <span>{labels[id]}</span>
              </button>
            );
          })}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {!isCompact ? (
            <Button
              variant="ghost-muted"
              size="icon-sm"
              aria-label={maximized ? labels.restore : labels.maximize}
              onClick={onToggleMaximized}
            >
              {maximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </Button>
          ) : null}
          <Button variant="ghost-muted" size="icon-sm" aria-label={labels.close} onClick={onClose}>
            <X className="size-3.5" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {activeTab === 'subtasks' && subtasksContent ? (
          subtasksContent
        ) : (
          <Empty className="h-full">
            <EmptyTitle>{labels.placeholderTitle}</EmptyTitle>
            <EmptyDescription>{labels.placeholderDescription}</EmptyDescription>
          </Empty>
        )}
      </div>
    </div>
  );

  if (!open) {
    return null;
  }

  if (isCompact) {
    return (
      <Sheet open={open} onOpenChange={handleSheetOpenChange}>
        <SheetPopup side="right" showCloseButton={false} className="w-full max-w-lg p-0">
          {panelBody}
        </SheetPopup>
      </Sheet>
    );
  }

  return (
    <aside
      data-slot="workspace-right-panel"
      style={maximized ? undefined : { width }}
      className={cn(
        'relative flex h-full shrink-0 flex-col border-l border-border bg-background',
        maximized && 'flex-1',
      )}
    >
      {!maximized ? (
        <button
          ref={drag.ref}
          type="button"
          aria-label={labels.resize}
          onPointerDown={drag.onPointerDown}
          onPointerMove={drag.onPointerMove}
          onPointerUp={drag.onPointerUp}
          onPointerCancel={drag.onPointerCancel}
          onLostPointerCapture={drag.onLostPointerCapture}
          className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize bg-transparent transition-colors hover:bg-primary/20"
        />
      ) : null}
      {panelBody}
    </aside>
  );
});
