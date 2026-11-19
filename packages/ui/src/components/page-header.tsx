import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../hooks/use-persist-callback';
import { PanelLeftOpen } from '../icons';
import { cn } from '../lib/cn';
import { useAppShellContext } from './app-shell-context';
import { Button } from './button';
import { Tooltip } from './tooltip';

export interface PageHeaderProps {
  title?: string;
  breadcrumb?: ReactNode;
  icon?: ReactNode;
  leading?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
  /** Automatically display the sidebar toggle button when inside AppShell with sidebar hidden. Default true. */
  showSidebarTrigger?: boolean;
}

export const PageHeader = memo(function PageHeader({
  title,
  breadcrumb,
  icon,
  leading,
  filters,
  actions,
  showSidebarTrigger = true,
}: PageHeaderProps) {
  const shell = useAppShellContext();
  const showTrigger = Boolean(shell && !shell.sidebarVisible && showSidebarTrigger);
  const isMacDrag = shell?.titleBarInset === 'mac';
  const needsInset = Boolean(shell?.needsTrafficLightInset);
  const triggerLabel = shell?.isCompact ? '打开导航' : '展开侧栏';
  const toggleSidebar = usePersistCallback(() => {
    shell?.toggleSidebar();
  });

  return (
    <div data-slot="page-header" className="@container shrink-0">
      <header
        className={cn(
          'flex h-(--baton-page-header-height) items-center gap-3 border-b border-border bg-card px-(--baton-page-padding-x)',
          isMacDrag && 'baton-drag-region',
          needsInset && 'pl-(--baton-mac-traffic-light-width)',
        )}
      >
        <div className="flex min-w-0 shrink-1 items-center gap-2">
          {showTrigger && (
            <Tooltip content={triggerLabel}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={triggerLabel}
                aria-expanded={shell?.sidebarOpen}
                onClick={toggleSidebar}
              >
                <PanelLeftOpen aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
          {leading}
          {breadcrumb ? (
            <div className="min-w-0">{breadcrumb}</div>
          ) : (
            <>
              {icon && (
                <span aria-hidden="true" className="shrink-0 [&>svg]:size-4">
                  {icon}
                </span>
              )}
              {title && <h1 className="truncate text-section font-medium">{title}</h1>}
            </>
          )}
        </div>
        {filters && !shell?.isCompact && (
          <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 @min-[36rem]:flex">
            {filters}
          </div>
        )}
        {actions && <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
    </div>
  );
});
