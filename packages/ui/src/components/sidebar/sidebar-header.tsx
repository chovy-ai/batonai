import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarHeader = memo(function SidebarHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn('flex shrink-0 flex-col gap-2 p-2', className)}
      {...props}
    />
  );
});
