import { type MouseEvent, memo, type ReactNode, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { PanelLeft } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';
import { KanbanCollapsedColumnHeader } from './kanban-column-header-collapsed';
import { useKanbanBoardContext, useKanbanColumnContext } from './kanban-context';
import { taskTextWidth } from './task-text-width';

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

const DENSITY_STYLES = {
  compact: {
    size: 'icon-xs',
    stroke: 1.75,
    icon: 'size-3.5 text-muted-foreground/80',
    title: 'text-task-body font-semibold',
  },
  default: {
    size: 'icon-xs',
    stroke: undefined,
    icon: 'size-3.5 text-muted-foreground',
    title: 'text-label font-medium',
  },
} as const;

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
  const isCompact = board?.density === 'compact';
  const densityStyle = DENSITY_STYLES[board?.density ?? 'default'];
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
    return (
      <KanbanCollapsedColumnHeader
        title={title}
        count={resolvedCount}
        icon={icon}
        isSwimlaneHeader={isSwimlaneHeader}
        ariaLabel={t('actionColonTarget', { action: resolvedExpandLabel, target: title })}
        className={className}
        focusRef={focusReplacement}
        onToggle={handleToggleCollapse}
      />
    );
  }

  const collapseButton = collapsible && column?.onCollapsedChange && (
    <Tooltip content={resolvedCollapseLabel}>
      <Button
        type="button"
        ref={focusReplacement}
        variant="ghost"
        size={densityStyle.size}
        aria-label={t('actionColonTarget', { action: resolvedCollapseLabel, target: title })}
        aria-expanded={true}
        onClick={handleToggleCollapse}
      >
        <PanelLeft
          aria-hidden="true"
          strokeWidth={densityStyle.stroke}
          className={densityStyle.icon}
        />
      </Button>
    </Tooltip>
  );

  const countLabel = wipLimit !== undefined ? `${resolvedCount}/${wipLimit}` : resolvedCount;

  return (
    <header
      ref={column?.dragHandleRef}
      data-slot="kanban-column-header"
      className={cn(
        'sticky top-0 z-10 flex shrink-0 items-center gap-1.5 px-0.5',
        isCompact ? 'h-10 gap-1.25 px-1' : 'min-h-7',
        !isSwimlaneHeader && !isCompact && 'mb-2',
        column?.draggable && 'cursor-grab active:cursor-grabbing',
        className,
      )}
    >
      {icon && (
        <span
          aria-hidden="true"
          className={cn(
            'flex size-3.5 shrink-0 items-center justify-center text-kanban-muted',
            isCompact && 'text-muted-foreground',
          )}
        >
          {icon}
        </span>
      )}
      <h2
        className={cn('min-w-0 truncate text-kanban-foreground', densityStyle.title)}
        style={isCompact ? { width: taskTextWidth(title, 13.5, 600) } : undefined}
      >
        {title}
      </h2>
      {resolvedCount !== undefined && (
        <span
          className={cn(
            'shrink-0 text-micro tabular-nums',
            isCompact ? 'ml-0.75 translate-y-px font-mono font-normal text-caption' : 'font-medium',
            isWipExceeded
              ? 'rounded-sm bg-warning px-1.5 py-0.5 text-warning-foreground'
              : 'text-kanban-muted',
          )}
        >
          {countLabel}
        </span>
      )}
      <div
        className={cn(
          'ml-auto flex shrink-0 items-center text-kanban-muted',
          isCompact ? '-mr-1.25 gap-0 [&_button]:size-5' : 'gap-1',
        )}
      >
        {isCompact ? (
          <>
            {actions}
            {collapseButton}
          </>
        ) : (
          <>
            {collapseButton}
            {actions}
          </>
        )}
      </div>
    </header>
  );
});
