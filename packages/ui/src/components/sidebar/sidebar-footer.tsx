import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarFooter = memo(function SidebarFooter({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn('flex shrink-0 flex-col gap-2 border-t border-sidebar-border p-2', className)}
      {...props}
    />
  );
});
