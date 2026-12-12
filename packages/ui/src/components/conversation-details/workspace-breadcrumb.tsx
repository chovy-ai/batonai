import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface WorkspaceBreadcrumbProps {
  readonly ariaLabel: string;
  readonly children: ReactNode;
  readonly className?: string;
}

export const WorkspaceBreadcrumb = memo(function WorkspaceBreadcrumb({
  ariaLabel,
  children,
  className,
}: WorkspaceBreadcrumbProps) {
  return (
    <nav aria-label={ariaLabel} className={cn('min-w-0', className)}>
      <ol className="m-0 flex min-w-0 list-none items-center gap-2 p-0 text-sm sm:gap-3">
        {children}
      </ol>
    </nav>
  );
});
