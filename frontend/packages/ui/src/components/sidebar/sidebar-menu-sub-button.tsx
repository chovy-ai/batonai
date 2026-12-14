import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarMenuSubButtonProps extends ComponentProps<'button'> {
  readonly isActive?: boolean;
  readonly size?: 'sm' | 'md';
}

export const SidebarMenuSubButton = memo(function SidebarMenuSubButton({
  isActive = false,
  size = 'sm',
  className,
  ...props
}: SidebarMenuSubButtonProps) {
  return (
    <button
      type="button"
      data-sidebar="menu-sub-button"
      data-slot="sidebar-menu-sub-button"
      data-active={isActive ? 'true' : undefined}
      data-size={size}
      className={cn(
        "flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-lg px-2 text-left text-sidebar-foreground outline-none ring-ring transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset active:bg-sidebar-row-active active:text-sidebar-foreground disabled:pointer-events-none disabled:opacity-64 aria-disabled:pointer-events-none aria-disabled:opacity-64 data-[active=true]:bg-sidebar-row-selected data-[active=true]:text-sidebar-foreground [&>span:last-child]:truncate [&>svg:not([class*='size-'])]:size-4 [&>svg]:shrink-0 [&>svg]:text-sidebar-muted-foreground",
        size === 'md' ? 'text-sm' : 'text-xs',
        className,
      )}
      {...props}
    />
  );
});
