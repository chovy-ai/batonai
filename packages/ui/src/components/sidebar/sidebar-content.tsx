import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarContent = memo(function SidebarContent({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn('flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-1', className)}
      {...props}
    />
  );
});
