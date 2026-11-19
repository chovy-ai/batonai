import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { PanelLeftClose, X } from '../../icons';
import { cn } from '../../lib/cn';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';

export interface SidebarProps {
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  /** Accessible name for the navigation landmark. Default '主导航'. */
  label?: string;
  /** Show a built-in collapse button inside the sidebar header on wide screens. Default true. */
  showCollapseButton?: boolean;
}

export const Sidebar = memo(function Sidebar({
  header,
  footer,
  children,
  label = '主导航',
  showCollapseButton = true,
}: SidebarProps) {
  const shell = useAppShellContext();
  const isCompactDrawer = Boolean(shell?.isCompact);
  const isMac = shell?.titleBarInset === 'mac';
  const isDesktopMac = Boolean(shell && !shell.isCompact && isMac);
  const canCollapse = Boolean(shell && !shell.isCompact && showCollapseButton);
  const collapse = usePersistCallback(() => {
    shell?.toggleSidebar();
  });
  const closeDrawer = usePersistCallback(() => {
    shell?.closeSidebar();
  });

  return (
    <div
      data-slot="sidebar"
      className={cn(
        'flex h-full min-h-0 flex-col text-foreground',
        isCompactDrawer ? 'bg-popover text-popover-foreground' : 'bg-background',
      )}
    >
      {(header || canCollapse || isDesktopMac || isCompactDrawer) && (
        <header
          data-slot="sidebar-header"
          className={cn(
            'flex h-(--baton-page-header-height) shrink-0 items-center justify-between gap-2 px-3',
            isCompactDrawer && 'border-b border-border',
            isDesktopMac && 'baton-drag-region pl-(--baton-mac-traffic-light-width)',
            isCompactDrawer && isMac && 'pl-(--baton-mac-traffic-light-width)',
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {header ??
              (isCompactDrawer && (
                <span className="truncate text-section font-medium">{label}</span>
              ))}
          </div>
          {canCollapse && (
            <Tooltip content="收起侧栏">
              <Button variant="ghost" size="icon-sm" aria-label="收起侧栏" onClick={collapse}>
                <PanelLeftClose aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
          {isCompactDrawer && (
            <Tooltip content="关闭导航">
              <Button variant="ghost" size="icon-sm" aria-label="关闭导航" onClick={closeDrawer}>
                <X aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
        </header>
      )}
      <nav
        aria-label={label}
        data-slot="sidebar-nav"
        className="baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2"
      >
        <div className="grid gap-3">{children}</div>
      </nav>
      {footer && (
        <footer data-slot="sidebar-footer" className="shrink-0 border-t border-border px-2 py-2">
          {footer}
        </footer>
      )}
    </div>
  );
});
