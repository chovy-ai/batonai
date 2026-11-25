import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronRight, GripHorizontal } from '../../icons';
import { cn } from '../../lib/cn';
import { useKanbanSwimlaneContext } from './kanban-context';

export interface KanbanSwimlaneHeaderProps {
  title: string;
  count?: number;
  icon?: ReactNode;
  actions?: ReactNode;
  collapsible?: boolean;
  className?: string;
}

export const KanbanSwimlaneHeader = memo(function KanbanSwimlaneHeader({
  title,
  count,
  icon,
  actions,
  collapsible = true,
  className,
}: KanbanSwimlaneHeaderProps) {
  const t = useTranslator(uiMessages);
  const swimlane = useKanbanSwimlaneContext();
  const collapsed = swimlane?.collapsed ?? false;

  const handleToggle = usePersistCallback(() => {
    swimlane?.onCollapsedChange?.(!collapsed);
  });

  return (
    <div
      data-slot="kanban-swimlane-header"
      data-collapsed={collapsed ? 'true' : undefined}
      className={cn(
        'sticky top-10 z-10 flex w-full items-center justify-between gap-2 bg-kanban px-4 py-2',
        className,
      )}
    >
      <div className="sticky left-3 flex min-w-0 items-center gap-1.5">
        {swimlane?.dragHandleRef && (
          <span
            ref={swimlane.dragHandleRef}
            data-slot="kanban-swimlane-drag-handle"
            aria-hidden="true"
            className="cursor-grab text-kanban-muted"
          >
            <GripHorizontal className="size-4" />
          </span>
        )}
        {collapsible && swimlane?.onCollapsedChange ? (
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-label={
              collapsed
                ? t('kanbanExpandSwimlane', { title })
                : t('kanbanCollapseSwimlane', { title })
            }
            onClick={handleToggle}
            className="flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-left text-body font-medium text-kanban-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            {collapsed ? (
              <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-kanban-muted" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-kanban-muted" />
            )}
            {icon && (
              <span
                aria-hidden="true"
                className="flex size-3.5 shrink-0 items-center justify-center"
              >
                {icon}
              </span>
            )}
            <span className="truncate">{title}</span>
          </button>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5 px-1 py-0.5 text-body font-medium text-kanban-foreground">
            {icon && (
              <span
                aria-hidden="true"
                className="flex size-3.5 shrink-0 items-center justify-center"
              >
                {icon}
              </span>
            )}
            <span className="truncate">{title}</span>
          </div>
        )}
        {count !== undefined && (
          <span className="shrink-0 text-micro font-medium text-kanban-muted tabular-nums">
            {count}
          </span>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  );
});
