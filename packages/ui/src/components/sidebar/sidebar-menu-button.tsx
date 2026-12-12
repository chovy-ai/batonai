import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarMenuButtonProps extends ComponentProps<'button'> {
  readonly isActive?: boolean;
  readonly size?: 'default' | 'sm' | 'lg' | 'icon';
}

export const SidebarMenuButton = memo(function SidebarMenuButton({
  isActive = false,
  size = 'default',
  className,
  ...props
}: SidebarMenuButtonProps) {
  return (
    <button
      type="button"
      data-slot="sidebar-menu-button"
      data-active={isActive || undefined}
      data-size={size}
      className={cn(
        'flex cursor-pointer items-center gap-2 overflow-hidden rounded-(--baton-radius-control) text-left text-sm text-sidebar-muted-foreground outline-none transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring data-[active]:bg-sidebar-row-selected data-[active]:font-medium data-[active]:text-sidebar-foreground',
        size === 'icon'
          ? 'size-8 shrink-0 justify-center px-0'
          : size === 'sm'
            ? 'h-7 w-full px-2.5 text-xs'
            : size === 'lg'
              ? 'h-11 w-full px-2.5 text-sm'
              : 'h-8 w-full px-2.5 text-sm',
        className,
      )}
      {...props}
    />
  );
});
