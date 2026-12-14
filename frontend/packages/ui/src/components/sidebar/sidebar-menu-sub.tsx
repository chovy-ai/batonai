import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarMenuSub = memo(function SidebarMenuSub({
  className,
  ...props
}: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      className={cn(
        'mx-3 flex min-w-0 flex-col gap-0.5 border-l border-sidebar-border px-2 py-0.5',
        className,
      )}
      {...props}
    />
  );
});
