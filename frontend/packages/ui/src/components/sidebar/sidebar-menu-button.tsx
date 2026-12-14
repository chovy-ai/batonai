import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarMenuButtonProps extends ComponentProps<'button'> {
  readonly isActive?: boolean;
  readonly variant?: 'default' | 'outline';
  readonly size?: 'default' | 'sm' | 'lg' | 'icon';
}

export const SidebarMenuButton = memo(function SidebarMenuButton({
  isActive = false,
  variant = 'default',
  size = 'default',
  className,
  ...props
}: SidebarMenuButtonProps) {
  return (
    <button
      type="button"
      data-sidebar="menu-button"
      data-slot="sidebar-menu-button"
      data-active={isActive ? 'true' : undefined}
      data-size={size}
      className={cn(
        "peer/menu-button flex cursor-pointer items-center gap-(--baton-sidebar-control-gap) overflow-hidden rounded-(--baton-radius-control) text-left outline-none ring-ring transition-[width,height,padding,color,background-color] hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset active:bg-sidebar-row-active active:text-sidebar-foreground disabled:pointer-events-none disabled:opacity-64 aria-disabled:pointer-events-none aria-disabled:opacity-64 data-[active=true]:bg-sidebar-row-selected data-[active=true]:font-medium data-[active=true]:text-sidebar-foreground [&>span:last-child]:truncate [&>svg:not([class*='size-'])]:size-4 [&>svg]:shrink-0 [&>svg]:text-(--baton-sidebar-icon-color) hover:[&>svg]:text-sidebar-foreground active:[&>svg]:text-sidebar-foreground data-[active=true]:[&>svg]:text-sidebar-foreground",
        variant === 'outline'
          ? 'bg-sidebar-control-surface ring-1 ring-sidebar-border'
          : 'font-medium text-sidebar-muted-foreground/80',
        size === 'icon'
          ? 'size-8 shrink-0 justify-center p-0'
          : size === 'sm'
            ? 'h-7 w-full px-(--baton-sidebar-row-content-inset) py-1.5 text-xs'
            : size === 'lg'
              ? 'h-12 w-full px-(--baton-sidebar-row-content-inset) py-2 text-sm'
              : 'h-8 w-full px-(--baton-sidebar-row-content-inset) py-1.5 text-sm',
        className,
      )}
      {...props}
    />
  );
});
