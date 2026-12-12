import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarContent = memo(function SidebarContent({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-sidebar="content"
      data-slot="sidebar-content"
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-1 overflow-x-clip overflow-y-auto px-(--baton-sidebar-content-inset) py-1 [overflow-anchor:none]',
        className,
      )}
      {...props}
    />
  );
});
