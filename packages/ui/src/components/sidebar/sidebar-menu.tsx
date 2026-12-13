import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarMenu = memo(function SidebarMenu({
  className,
  ...props
}: ComponentProps<'ul'>) {
  return (
    <ul
      data-sidebar="menu"
      data-slot="sidebar-menu"
      className={cn('flex w-full min-w-0 flex-col gap-1', className)}
      {...props}
    />
  );
});
