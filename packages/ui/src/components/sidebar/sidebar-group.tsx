import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarGroup = memo(function SidebarGroup({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-group"
      className={cn('relative flex w-full min-w-0 flex-col py-1', className)}
      {...props}
    />
  );
});
