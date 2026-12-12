import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarMenuSubItem = memo(function SidebarMenuSubItem({
  className,
  ...props
}: ComponentProps<'li'>) {
  return (
    <li
      data-slot="sidebar-menu-sub-item"
      className={cn('group/menu-sub-item relative', className)}
      {...props}
    />
  );
});
