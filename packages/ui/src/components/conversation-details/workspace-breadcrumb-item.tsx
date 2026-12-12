import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface WorkspaceBreadcrumbItemProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly current?: boolean;
}

export const WorkspaceBreadcrumbItem = memo(function WorkspaceBreadcrumbItem({
  children,
  className,
  current = false,
}: WorkspaceBreadcrumbItemProps) {
  return (
    <li
      aria-current={current ? 'page' : undefined}
      className={cn(
        'flex min-w-0 items-center font-medium',
        current ? 'text-foreground' : 'shrink-0 text-muted-foreground',
        className,
      )}
    >
      {children}
    </li>
  );
});
