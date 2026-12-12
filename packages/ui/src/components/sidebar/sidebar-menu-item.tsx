import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarMenuItem = memo(function SidebarMenuItem({
  className,
  ...props
}: ComponentProps<'li'>) {
  return (
    <li
      data-slot="sidebar-menu-item"
      className={cn('group/menu-item relative', className)}
      {...props}
    />
  );
});
