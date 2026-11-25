import { type MouseEvent, memo, type ReactNode, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { PanelLeftClose, PanelLeftOpen } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';
import { useKanbanBoardContext, useKanbanColumnContext } from './kanban-context';

export interface KanbanColumnHeaderProps {
  title: string;
  count?: number;
  wipLimit?: number;
  icon?: ReactNode;
  actions?: ReactNode;
  collapsible?: boolean;
  collapseLabel?: string;
  expandLabel?: string;
  className?: string;
}

export const KanbanColumnHeader = memo(function KanbanColumnHeader({
  title,
  count,
  wipLimit,
  icon,
  actions,
  collapsible = true,
  collapseLabel,
  expandLabel,
  className,
}: KanbanColumnHeaderProps) {
  const t = useTranslator(uiMessages);
  const resolvedCollapseLabel = collapseLabel ?? t('kanbanCollapseColumn');
  const resolvedExpandLabel = expandLabel ?? t('kanbanExpandColumn');
  const board = useKanbanBoardContext();
  const column = useKanbanColumnContext();

  const collapsed = column?.collapsed ?? false;
  const isSwimlaneHeader = board?.layout === 'swimlanes';
  const resolvedCount = count ?? column?.count;
  const isWipExceeded =
    wipLimit !== undefined && resolvedCount !== undefined && resolvedCount > wipLimit;

  const restoreFocus = useRef(false);
  const handleToggleCollapse = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    restoreFocus.current = event.currentTarget === document.activeElement;
    column?.onCollapsedChange?.(!collapsed);
  });

  const focusReplacement = usePersistCallback((element: HTMLButtonElement | null) => {
    if (element && restoreFocus.current) {
      restoreFocus.current = false;
      element.focus();
    }
  });

  if (collapsed) {
    const tooltipLabel = resolvedCount !== undefined ? `${title} · ${resolvedCount}` : title;
    return (
      <Tooltip content={tooltipLabel} side="right">
        <button
          type="button"
          ref={focusReplacement}
          data-slot="kanban-column-header"
          data-collapsed="true"
          aria-label={t('actionColonTarget', { action: resolvedExpandLabel, target: title })}
          aria-expanded={false}
          onClick={handleToggleCollapse}
          className={cn(
            'relative flex h-full w-full items-center gap-2 rounded-lg px-1 py-2.5 text-kanban-foreground outline-none transition-colors hover:bg-selection focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
            isSwimlaneHeader ? 'flex-row justify-center rounded-b-none py-2' : 'flex-col',
            className,
          )}
        >
          {icon && (
            <span
              aria-hidden="true"
              className="flex size-3.5 shrink-0 items-center justify-center text-kanban-muted"
            >
              {icon}
            </span>
          )}
          {!isSwimlaneHeader && (
            <>
              <span className="max-h-48 truncate text-label font-medium [writing-mode:vertical-lr]">
                {title}
              </span>
              {resolvedCount !== undefined && (
                <span className="text-micro font-medium text-kanban-muted tabular-nums">
                  {resolvedCount}
                </span>
              )}
            </>
          )}
          <PanelLeftOpen aria-hidden="true" className="size-3.5 shrink-0 text-kanban-muted" />
        </button>
      </Tooltip>
    );
  }

  return (
    <header
      ref={column?.dragHandleRef}
      data-slot="kanban-column-header"
      className={cn(
        'sticky top-0 z-10 flex min-h-7 shrink-0 items-center gap-1.5 px-0.5',
        !isSwimlaneHeader && 'mb-2',
        column?.draggable && 'cursor-grab active:cursor-grabbing',
        className,
      )}
    >
      {icon && (
        <span
          aria-hidden="true"
          className="flex size-3.5 shrink-0 items-center justify-center text-kanban-muted"
        >
          {icon}
        </span>
      )}
      <h2 className="min-w-0 truncate text-label font-medium text-kanban-foreground">{title}</h2>
      {resolvedCount !== undefined && (
        <span
          className={cn(
            'shrink-0 text-micro font-medium tabular-nums',
            isWipExceeded
              ? 'rounded-sm bg-warning px-1.5 py-0.5 text-warning-foreground'
              : 'text-kanban-muted',
          )}
        >
          {wipLimit !== undefined ? `${resolvedCount}/${wipLimit}` : resolvedCount}
        </span>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1 text-kanban-muted">
        {collapsible && column?.onCollapsedChange && (
          <Tooltip content={resolvedCollapseLabel}>
            <Button
              type="button"
              ref={focusReplacement}
              variant="ghost"
              size="icon-xs"
              aria-label={t('actionColonTarget', { action: resolvedCollapseLabel, target: title })}
              aria-expanded={true}
              onClick={handleToggleCollapse}
            >
              <PanelLeftClose aria-hidden="true" className="size-3.5" />
            </Button>
          </Tooltip>
        )}
        {actions}
      </div>
    </header>
  );
});
