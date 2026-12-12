import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarMenuSubButtonProps extends ComponentProps<'button'> {
  readonly isActive?: boolean;
}

export const SidebarMenuSubButton = memo(function SidebarMenuSubButton({
  isActive = false,
  className,
  ...props
}: SidebarMenuSubButtonProps) {
  return (
    <button
      type="button"
      data-slot="sidebar-menu-sub-button"
      data-active={isActive || undefined}
      className={cn(
        'flex h-7 w-full items-center gap-2 overflow-hidden rounded-md px-2 text-left text-xs text-sidebar-muted-foreground outline-none transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active]:bg-sidebar-row-selected data-[active]:text-sidebar-foreground',
        className,
      )}
      {...props}
    />
  );
});
