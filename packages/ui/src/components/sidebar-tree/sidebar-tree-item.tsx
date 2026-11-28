import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { SidebarTreeIconAction } from './sidebar-tree-icon-action';

export interface SidebarTreeItemProps {
  readonly label: string;
  readonly icon?: ReactNode;
  readonly iconAction?: {
    readonly label: string;
    readonly expanded: boolean;
    readonly onClick: () => void;
  };
  readonly trailing?: ReactNode;
  readonly count?: number;
  readonly countTone?: 'muted' | 'accent';
  readonly size?: 'default' | 'sm' | 'comfortable' | 'task' | 'task-child';
  readonly active?: boolean;
  readonly indicator?: ReactNode;
  readonly actions?: ReactNode;
  readonly onClick?: () => void;
  readonly className?: string;
}

const ITEM_SIZES = {
  sm: 'h-6.25 px-1.5 text-task-chip',
  default: 'h-7 text-caption',
  comfortable: 'h-7.5 text-task-property',
  task: 'h-8.5 px-2.5 text-body',
  'task-child': 'h-7.5 px-1.75 text-label',
} as const;

const ITEM_GAPS = {
  task: 'gap-2',
  sm: 'gap-1',
  default: 'gap-1.25',
  comfortable: 'gap-2',
  'task-child': 'gap-1.25',
} as const;

export const SidebarTreeItem = memo(function SidebarTreeItem({
  label,
  icon,
  iconAction,
  trailing,
  count,
  countTone = 'muted',
  size = 'default',
  active = false,
  indicator,
  actions,
  onClick,
  className,
}: SidebarTreeItemProps) {
  return (
    <div
      data-slot="sidebar-tree-item"
      data-active={active ? 'true' : undefined}
      className={cn(
        'group/tree-item relative flex min-w-0 items-center gap-2 rounded-md px-2 transition-colors',
        ITEM_SIZES[size],
        active
          ? 'bg-selection font-medium text-foreground'
          : 'text-subtle-foreground hover:bg-hover hover:text-foreground',
        className,
      )}
    >
      {iconAction && <SidebarTreeIconAction icon={icon} action={iconAction} />}

      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-w-0 flex-1 items-center text-left outline-none focus-visible:outline-none focus-visible:ring-shadow-task-selection',
          ITEM_GAPS[size],
        )}
      >
        {icon && !iconAction && (
          <span
            aria-hidden="true"
            className={cn(
              'flex shrink-0 items-center justify-center',
              size === 'sm' || size === 'task-child' ? 'size-3.5' : 'size-4',
              active ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </button>
      {indicator && !actions && <span className="flex shrink-0 items-center">{indicator}</span>}
      {trailing && <span className="flex shrink-0 items-center">{trailing}</span>}
      {(count !== undefined || actions) && (
        <span
          className={cn('relative flex h-5 shrink-0 items-center justify-end', actions && 'w-5')}
        >
          {actions && indicator && (
            <span className="motion-safe:transition-opacity motion-safe:duration-(--baton-duration-hover) group-hover/tree-item:opacity-0 group-focus-within/tree-item:opacity-0">
              {indicator}
            </span>
          )}
          {count !== undefined && count > 0 && (
            <span
              className={cn(
                'font-mono text-caption tabular-nums',
                countTone === 'accent'
                  ? 'font-semibold text-accent-subtle'
                  : 'text-muted-foreground group-data-[active=true]/tree-item:text-subtle-foreground',
                actions &&
                  'motion-safe:transition-opacity motion-safe:duration-(--baton-duration-hover) group-hover/tree-item:opacity-0 group-focus-within/tree-item:opacity-0',
              )}
            >
              {count}
            </span>
          )}
          {actions && (
            <span className="absolute inset-0 flex items-center justify-center opacity-0 pointer-events-none motion-safe:transition-opacity motion-safe:duration-(--baton-duration-hover) group-hover/tree-item:opacity-100 group-hover/tree-item:pointer-events-auto group-focus-within/tree-item:opacity-100 group-focus-within/tree-item:pointer-events-auto">
              {actions}
            </span>
          )}
        </span>
      )}
    </div>
  );
});
