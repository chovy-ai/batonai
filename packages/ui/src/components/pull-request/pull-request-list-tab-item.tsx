import { type MouseEvent, memo, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { PanelTabCloseButton } from '../panel-tab-close-button/panel-tab-close-button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { PullRequestStatusKind } from './pull-request-presentation';
import { PullRequestStatusIcon } from './pull-request-status-icon';

const PR_TAB_DRAG_MIME = 'application/x-baton-pr-tab';

export interface PullRequestListTabView {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly fullName: string;
  readonly status: PullRequestStatusKind;
  readonly isDraft: boolean;
}

export interface PullRequestListTabItemProps {
  readonly tab: PullRequestListTabView;
  readonly active: boolean;
  readonly closeLabel: string;
  readonly onActivate: (tabId: string) => void;
  readonly onClose: (tabId: string) => void;
  readonly onContextMenu: (tab: PullRequestListTabView, x: number, y: number) => void;
  readonly onMoveTab?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
}

export const PullRequestListTabItem = memo(function PullRequestListTabItem({
  tab,
  active,
  closeLabel,
  onActivate,
  onClose,
  onContextMenu,
  onMoveTab,
}: PullRequestListTabItemProps) {
  const tabRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropEdge, setDropEdge] = useState<'left' | 'right' | null>(null);
  const dropEdgeRef = useRef<'left' | 'right' | null>(null);
  dropEdgeRef.current = dropEdge;

  const handleClick = usePersistCallback(() => onActivate(tab.id));
  const handleClose = usePersistCallback(() => onClose(tab.id));
  const handleAuxClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1) {
      event.preventDefault();
      event.stopPropagation();
      onClose(tab.id);
    }
  });
  const handleContextMenu = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onContextMenu(tab, event.clientX, event.clientY);
  });
  const handleDragStart = usePersistCallback((event: DragEvent) => {
    if (!event.dataTransfer) {
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(PR_TAB_DRAG_MIME, tab.id);
    setDragging(true);
  });
  const handleDragEnd = usePersistCallback(() => {
    setDragging(false);
    setDropEdge(null);
  });
  const handleDragOver = usePersistCallback((event: DragEvent) => {
    const el = tabRef.current;
    if (!onMoveTab || !el || !event.dataTransfer?.types.includes(PR_TAB_DRAG_MIME)) {
      return;
    }
    event.preventDefault();
    const rect = el.getBoundingClientRect();
    setDropEdge(event.clientX < rect.left + rect.width / 2 ? 'left' : 'right');
  });
  const handleDragLeave = usePersistCallback(() => setDropEdge(null));
  const handleDrop = usePersistCallback((event: DragEvent) => {
    const sourceId = event.dataTransfer?.getData(PR_TAB_DRAG_MIME);
    const edge = dropEdgeRef.current ?? 'right';
    setDropEdge(null);
    if (sourceId && sourceId !== tab.id) {
      event.preventDefault();
      onMoveTab?.(sourceId, tab.id, edge);
    }
  });

  useEffect(() => {
    const el = tabRef.current;
    if (!el || !onMoveTab) {
      return;
    }
    el.addEventListener('dragstart', handleDragStart);
    el.addEventListener('dragend', handleDragEnd);
    el.addEventListener('dragover', handleDragOver);
    el.addEventListener('dragleave', handleDragLeave);
    el.addEventListener('drop', handleDrop);
    return () => {
      el.removeEventListener('dragstart', handleDragStart);
      el.removeEventListener('dragend', handleDragEnd);
      el.removeEventListener('dragover', handleDragOver);
      el.removeEventListener('dragleave', handleDragLeave);
      el.removeEventListener('drop', handleDrop);
    };
  }, [onMoveTab]);

  const tooltip = `${tab.fullName} #${tab.number}: ${tab.title}`;

  return (
    <div
      ref={tabRef}
      draggable={Boolean(onMoveTab)}
      data-slot="right-panel-tab"
      data-tab-id={tab.id}
      data-active={active ? 'true' : undefined}
      className={cn(
        'group/tab relative inline-flex h-6 max-w-36 shrink-0 items-center gap-1 rounded-md pl-1.5 pr-2 text-xs transition-colors select-none [-webkit-app-region:no-drag]',
        active
          ? 'bg-accent text-foreground'
          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
        dragging && 'opacity-50',
      )}
    >
      {dropEdge === 'left' ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0.5 -left-0.5 w-0.5 rounded-full bg-primary"
        />
      ) : null}
      {dropEdge === 'right' ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0.5 -right-0.5 w-0.5 rounded-full bg-primary"
        />
      ) : null}
      <PanelTabCloseButton label={closeLabel} onClick={handleClose}>
        <PullRequestStatusIcon status={tab.status} isDraft={tab.isDraft} size="sm" />
      </PanelTabCloseButton>
      <SharedTooltipTrigger label={tooltip} side="bottom">
        <button
          type="button"
          aria-pressed={active}
          onClick={handleClick}
          onAuxClick={handleAuxClick}
          onContextMenu={handleContextMenu}
          className="min-w-0 flex-1 cursor-pointer truncate text-left font-mono text-xs font-medium tabular-nums outline-none"
        >
          {`#${tab.number}`}
        </button>
      </SharedTooltipTrigger>
    </div>
  );
});
