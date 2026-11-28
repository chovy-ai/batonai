import { memo, type ReactNode } from 'react';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import type { SidebarTreeItemProps } from './sidebar-tree-item';

interface SidebarTreeIconActionProps {
  readonly icon: ReactNode;
  readonly action: NonNullable<SidebarTreeItemProps['iconAction']>;
}

export const SidebarTreeIconAction = memo(function SidebarTreeIconAction({
  icon,
  action,
}: SidebarTreeIconActionProps) {
  return (
    <button
      type="button"
      aria-label={action.label}
      aria-expanded={action.expanded}
      onClick={action.onClick}
      className="relative flex size-5 shrink-0 items-center justify-center rounded-sm outline-none focus-visible:ring-shadow-control"
    >
      <span className="motion-safe:transition-opacity motion-safe:duration-(--baton-duration-hover) group-hover/tree-item:opacity-0 group-focus-within/tree-item:opacity-0">
        {icon}
      </span>
      <ChevronRight
        size={16}
        aria-hidden="true"
        className={cn(
          'absolute motion-safe:transition-[opacity,transform] motion-safe:duration-(--baton-duration-hover) opacity-0 group-hover/tree-item:opacity-100 group-focus-within/tree-item:opacity-100',
          action.expanded && 'rotate-90',
        )}
      />
    </button>
  );
});
