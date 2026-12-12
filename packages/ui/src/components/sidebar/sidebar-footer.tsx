import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarFooter = memo(function SidebarFooter({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      data-sidebar="footer"
      data-slot="sidebar-footer"
      className={cn(
        'flex shrink-0 flex-col gap-2 px-(--baton-sidebar-content-inset) pt-1 pb-(--baton-sidebar-content-inset)',
        className,
      )}
      {...props}
    />
  );
});
