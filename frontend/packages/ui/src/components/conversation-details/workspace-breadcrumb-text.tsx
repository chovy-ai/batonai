import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const WorkspaceBreadcrumbText = memo(function WorkspaceBreadcrumbText({
  children,
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      data-slot="workspace-breadcrumb-text"
      className={cn(
        'block min-w-0 truncate [text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:py-1.5',
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
});
