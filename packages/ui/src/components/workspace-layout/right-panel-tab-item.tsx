import { type MouseEvent, memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  Bot,
  FileCode,
  FileDiff,
  Files,
  FileText,
  Globe2,
  ListTree,
  MessagesSquare,
  TerminalSquare,
} from '../../icons';
import { cn } from '../../lib/cn';
import { PanelTabCloseButton } from '../panel-tab-close-button/panel-tab-close-button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { RightPanelSurfaceTab } from './right-panel-types';
import { useRightPanelTabDrag } from './use-right-panel-tab-drag';

export interface RightPanelTabItemProps {
  readonly tabId?: string;
  readonly surface: RightPanelSurfaceTab;
  readonly active: boolean;
  readonly selected: boolean;
  readonly dragEnabled: boolean;
  readonly closeLabel: string;
  readonly onActivate: (surfaceId: string, shiftKey: boolean) => void;
  readonly onClose: (surfaceId: string) => void;
  readonly onKeepOpen?: (surfaceId: string) => void;
  readonly onContextMenu: (surface: RightPanelSurfaceTab, clientX: number, clientY: number) => void;
  readonly onDropReorder?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
  readonly onDragStart?: (surfaceId: string) => void;
}

function renderSurfaceIcon(surface: RightPanelSurfaceTab) {
  switch (surface.kind) {
    case 'subtasks':
      return <ListTree className="size-3 shrink-0" aria-hidden />;
    case 'diff':
      return <FileDiff className="size-3 shrink-0" aria-hidden />;
    case 'files':
      return <Files className="size-3 shrink-0" aria-hidden />;
    case 'file':
      return surface.path && /\.(tsx?|jsx?|py|go|rs|json|css|html|sh)$/i.test(surface.path) ? (
        <FileCode className="size-3 shrink-0" aria-hidden />
      ) : (
        <FileText className="size-3 shrink-0" aria-hidden />
      );
    case 'preview':
      return <Globe2 className="size-3 shrink-0" aria-hidden />;
    case 'terminal':
      return <TerminalSquare className="size-3 shrink-0" aria-hidden />;
    case 'thread':
      return surface.threadKind === 'side-chat' ? (
        <MessagesSquare className="size-3 shrink-0" aria-hidden />
      ) : (
        <Bot className="size-3 shrink-0" aria-hidden />
      );
  }
}

function preventMiddleButtonDefault(event: MouseEvent<HTMLButtonElement>) {
  if (event.button === 1) {
    event.preventDefault();
  }
}

export const RightPanelTabItem = memo(function RightPanelTabItem({
  tabId,
  surface,
  active,
  selected,
  dragEnabled,
  closeLabel,
  onActivate,
  onClose,
  onKeepOpen,
  onContextMenu,
  onDropReorder,
  onDragStart,
}: RightPanelTabItemProps) {
  const tabRef = useRef<HTMLDivElement | null>(null);
  const { dragging, closestEdge } = useRightPanelTabDrag(
    tabRef,
    surface.id,
    dragEnabled,
    onDropReorder,
    onDragStart,
  );

  const handleButtonClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onActivate(surface.id, event.shiftKey);
  });
  const handleDoubleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!event.shiftKey && surface.preview) {
      onKeepOpen?.(surface.id);
    }
  });
  const handleClose = usePersistCallback(() => onClose(surface.id));
  const handleAuxClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1) {
      event.preventDefault();
      event.stopPropagation();
      onClose(surface.id);
    }
  });
  const handleContext = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onContextMenu(surface, event.clientX, event.clientY);
  });

  const showDot =
    surface.status === 'running' || surface.status === 'waiting' || surface.status === 'dirty';

  return (
    <div
      ref={tabRef}
      data-slot="right-panel-tab"
      data-surface-id={surface.id}
      data-active={active ? 'true' : undefined}
      data-active-tab={active ? 'true' : 'false'}
      data-selected={selected ? 'true' : undefined}
      data-selected-tab={selected ? 'true' : undefined}
      className={cn(
        'group/tab relative isolate inline-flex h-6 max-w-36 shrink-0 cursor-pointer items-center gap-0.5 rounded-md pr-2 pl-1.5 text-xs transition-colors select-none [-webkit-app-region:no-drag]',
        active
          ? 'bg-accent text-foreground'
          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
        selected &&
          'bg-primary/15 text-foreground ring-1 ring-inset ring-primary/50 hover:bg-primary/20',
        dragging && 'relative z-10 opacity-50',
      )}
    >
      {closestEdge === 'left' ? (
        <span
          aria-hidden
          data-drop-edge="left"
          className="pointer-events-none absolute inset-y-0.5 -left-0.5 w-0.5 rounded-full bg-primary"
        />
      ) : null}
      {closestEdge === 'right' ? (
        <span
          aria-hidden
          data-drop-edge="right"
          className="pointer-events-none absolute inset-y-0.5 -right-0.5 w-0.5 rounded-full bg-primary"
        />
      ) : null}
      <PanelTabCloseButton label={`${closeLabel}: ${surface.title}`} onClick={handleClose}>
        <span className="relative flex size-3 items-center justify-center">
          {renderSurfaceIcon(surface)}
          {showDot ? (
            <span
              aria-hidden
              className={cn(
                'absolute rounded-full size-1.5',
                surface.status === 'dirty'
                  ? '-right-0.5 -bottom-0.5 bg-current'
                  : '-top-0.5 -right-0.5',
                surface.status === 'running' && 'bg-muted-foreground',
                surface.status === 'waiting' && 'bg-info',
              )}
            />
          ) : null}
        </span>
      </PanelTabCloseButton>
      <SharedTooltipTrigger label={surface.tooltip ?? surface.title} side="bottom">
        <button
          id={tabId}
          type="button"
          role="tab"
          data-tab={surface.id}
          aria-selected={active}
          onClick={handleButtonClick}
          onDoubleClick={handleDoubleClick}
          onMouseDown={preventMiddleButtonDefault}
          onMouseUp={preventMiddleButtonDefault}
          onAuxClick={handleAuxClick}
          onContextMenu={handleContext}
          className="flex min-w-0 flex-1 cursor-pointer items-center text-left outline-none before:absolute before:inset-0 before:-z-10 before:rounded-md focus-visible:before:ring-2 focus-visible:before:ring-inset focus-visible:before:ring-ring"
        >
          <span className={cn('truncate', surface.preview && 'italic')}>{surface.title}</span>
        </button>
      </SharedTooltipTrigger>
    </div>
  );
});
