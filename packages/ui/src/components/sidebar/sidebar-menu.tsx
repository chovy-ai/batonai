import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarMenu = memo(function SidebarMenu({
  className,
  ...props
}: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="sidebar-menu"
      className={cn('flex w-full min-w-0 flex-col gap-0.5', className)}
      {...props}
    />
  );
});
