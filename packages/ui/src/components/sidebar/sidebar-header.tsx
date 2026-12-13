import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { useSidebarOptional } from './sidebar-context';
import { SidebarTrigger } from './sidebar-trigger';

export interface SidebarHeaderProps extends ComponentProps<'div'> {
  readonly withControlsInset?: boolean;
}

export const SidebarHeader = memo(function SidebarHeader({
  withControlsInset = false,
  className,
  children,
  ...props
}: SidebarHeaderProps) {
  const sidebar = useSidebarOptional();
  const isMobile = sidebar?.isMobile ?? false;

  return (
    <div
      data-sidebar="header"
      data-slot="sidebar-header"
      className={cn(
        'flex shrink-0 flex-col gap-2 p-2',
        withControlsInset &&
          (isMobile
            ? 'baton-drag-region h-(--baton-workspace-topbar-height) flex-row items-center gap-(--baton-workspace-titlebar-control-gap) py-0 pr-3 pl-[var(--baton-workspace-controls-left)]'
            : 'baton-drag-region h-(--baton-workspace-topbar-height) flex-row items-center gap-2 py-0 pr-3 pl-[var(--baton-workspace-titlebar-content-left)]'),
        className,
      )}
      {...props}
    >
      {withControlsInset && isMobile ? <SidebarTrigger /> : null}
      {children}
    </div>
  );
});
