import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarMenuButtonProps extends ComponentProps<'button'> {
  readonly isActive?: boolean;
  readonly size?: 'default' | 'sm' | 'lg';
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
        'flex w-full items-center gap-2 overflow-hidden rounded-(--baton-radius-control) px-2.5 text-left text-sm outline-none transition-colors hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring data-[active]:bg-sidebar-row-selected data-[active]:font-medium data-[active]:text-sidebar-foreground',
        size === 'sm' ? 'h-7 text-xs' : size === 'lg' ? 'h-11 text-sm' : 'h-8 text-sm',
        className,
      )}
      {...props}
    />
  );
});
