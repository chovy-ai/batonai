import { type MouseEvent, memo, type ReactNode } from 'react';
import { PanelLeftOpen } from '../../icons';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';

export interface KanbanCollapsedColumnHeaderProps {
  title: string;
  count?: number;
  icon?: ReactNode;
  isSwimlaneHeader: boolean;
  ariaLabel: string;
  className?: string;
  focusRef: (element: HTMLButtonElement | null) => void;
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const KanbanCollapsedColumnHeader = memo(function KanbanCollapsedColumnHeader({
  title,
  count,
  icon,
  isSwimlaneHeader,
  ariaLabel,
  className,
  focusRef,
  onToggle,
}: KanbanCollapsedColumnHeaderProps) {
  const tooltipLabel = count !== undefined ? `${title} · ${count}` : title;
  return (
    <Tooltip content={tooltipLabel} side="right">
      <button
        type="button"
        ref={focusRef}
        data-slot="kanban-column-header"
        data-collapsed="true"
        aria-label={ariaLabel}
        aria-expanded={false}
        onClick={onToggle}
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
            {count !== undefined && (
              <span className="text-micro font-medium text-kanban-muted tabular-nums">{count}</span>
            )}
          </>
        )}
        <PanelLeftOpen aria-hidden="true" className="size-3.5 shrink-0 text-kanban-muted" />
      </button>
    </Tooltip>
  );
});
