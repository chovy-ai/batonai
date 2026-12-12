import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export interface SidebarHeaderProps extends ComponentProps<'div'> {
  readonly withControlsInset?: boolean;
}

export const SidebarHeader = memo(function SidebarHeader({
  withControlsInset = false,
  className,
  ...props
}: SidebarHeaderProps) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn(
        'flex shrink-0 flex-col gap-2 p-2',
        withControlsInset &&
          'baton-drag-region h-(--baton-workspace-topbar-height) flex-row items-center gap-1 py-0 pr-1.5 pl-[var(--baton-workspace-titlebar-content-left)]',
        className,
      )}
      {...props}
    />
  );
});
