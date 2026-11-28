import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarTreeItemProps {
  readonly label: string;
  readonly icon?: ReactNode;
  readonly trailing?: ReactNode;
  readonly count?: number;
  readonly countTone?: 'muted' | 'accent';
  readonly size?: 'default' | 'sm' | 'comfortable';
  readonly active?: boolean;
  readonly indicator?: ReactNode;
  readonly actions?: ReactNode;
  readonly onClick?: () => void;
  readonly className?: string;
}

const ITEM_SIZES = {
  sm: 'h-6.25 px-1.5 text-[11.5px]',
  default: 'h-7 text-caption',
  comfortable: 'h-7.5 text-[12.5px]',
} as const;

export const SidebarTreeItem = memo(function SidebarTreeItem({
  label,
  icon,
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
          : 'text-subtle-foreground hover:bg-muted hover:text-foreground',
        className,
      )}
    >
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-w-0 flex-1 items-center text-left outline-none focus-visible:outline-2 focus-visible:outline-ring',
          size === 'sm' ? 'gap-1' : size === 'default' ? 'gap-1.25' : 'gap-2',
        )}
      >
        {icon && (
          <span
            aria-hidden="true"
            className={cn(
              'flex shrink-0 items-center justify-center',
              size === 'sm' ? 'size-3.5' : 'size-4',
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
            <span className="group-hover/tree-item:invisible group-focus-within/tree-item:invisible">
              {indicator}
            </span>
          )}
          {count !== undefined && count > 0 && (
            <span
              className={cn(
                'font-mono text-micro tabular-nums',
                countTone === 'accent'
                  ? 'font-semibold text-accent-subtle'
                  : 'text-muted-foreground group-data-[active=true]/tree-item:text-subtle-foreground',
                actions && 'group-hover/tree-item:invisible group-focus-within/tree-item:invisible',
              )}
            >
              {count}
            </span>
          )}
          {actions && (
            <span className="absolute inset-0 hidden items-center justify-center group-hover/tree-item:flex group-focus-within/tree-item:flex">
              {actions}
            </span>
          )}
        </span>
      )}
    </div>
  );
});
