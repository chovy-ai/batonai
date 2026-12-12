import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface WorkspaceBreadcrumbSeparatorProps {
  readonly className?: string;
  readonly children?: ReactNode;
}

export const WorkspaceBreadcrumbSeparator = memo(function WorkspaceBreadcrumbSeparator({
  className,
  children = '/',
}: WorkspaceBreadcrumbSeparatorProps) {
  return (
    <li aria-hidden="true" className={cn('flex shrink-0 items-center text-icon-muted', className)}>
      {children}
    </li>
  );
});
