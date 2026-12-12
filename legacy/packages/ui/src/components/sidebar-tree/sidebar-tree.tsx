import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarTreeProps {
  readonly label?: string;
  readonly density?: 'default' | 'task';
  readonly header?: ReactNode;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

export const SidebarTree = memo(function SidebarTree({
  label,
  density = 'default',
  header,
  footer,
  children,
  className,
}: SidebarTreeProps) {
  return (
    <aside
      data-slot="sidebar-tree"
      data-density={density}
      aria-label={label}
      className={cn(
        'group/tree flex h-full min-h-0 flex-col ring-shadow bg-sidebar text-foreground select-none',
        className,
      )}
    >
      {header && <div className="shrink-0">{header}</div>}
      <nav
        aria-label={label}
        className="baton-scrollbar min-h-0 flex-1 overflow-y-auto px-2 py-2 group-data-[density=task]/tree:pt-2.5"
      >
        <div className="flex flex-col gap-3.5 group-data-[density=task]/tree:gap-4.5">
          {children}
        </div>
      </nav>
      {footer && <div className="shrink-0 ring-shadow-divider-top p-2">{footer}</div>}
    </aside>
  );
});
