import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { PanelLeftOpen } from '../../icons';
import { cn } from '../../lib/cn';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { Breadcrumb, type BreadcrumbItem } from '../breadcrumb/breadcrumb';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';
import {
  type PageHeaderScope,
  type PageHeaderScopeOption,
  PageHeaderScopeSwitcher,
} from './page-header-scope';

export type { PageHeaderScope, PageHeaderScopeOption };

interface PageHeaderBaseProps {
  leading?: ReactNode;
  actions?: ReactNode;
  /** Optional toolbar rendered below the main header row using matching padding and height tokens. */
  toolbar?: ReactNode;
  /** Automatically display the sidebar toggle button when inside AppShell with sidebar hidden. Default true. */
  showSidebarTrigger?: boolean;
}

interface ListPageHeaderProps extends PageHeaderBaseProps {
  variant?: 'list';
  title: string;
  icon?: ReactNode;
  /** Turns the header title into a scope switcher dropdown while preserving the page h1 landmark. */
  scope?: PageHeaderScope;
  filters?: ReactNode;
  breadcrumbs?: never;
  breadcrumbLabel?: never;
}

interface DetailPageHeaderProps extends PageHeaderBaseProps {
  variant: 'detail';
  /** Parent breadcrumb trail; may be empty when no parent link is shown. */
  breadcrumbs: readonly BreadcrumbItem[];
  /** Current object title rendered as the active breadcrumb item (does not emit an h1). */
  title: string;
  /** Accessible label for the breadcrumb navigation landmark. */
  breadcrumbLabel?: string;
  icon?: never;
  scope?: never;
  filters?: never;
}

export type PageHeaderProps = ListPageHeaderProps | DetailPageHeaderProps;

export const PageHeader = memo(function PageHeader(props: PageHeaderProps) {
  const { actions, toolbar, leading, showSidebarTrigger = true } = props;
  const shell = useAppShellContext();
  const showTrigger = Boolean(shell && !shell.sidebarVisible && showSidebarTrigger);
  const isMacDrag = shell?.titleBarInset === 'mac';
  const needsInset = Boolean(shell?.needsTrafficLightInset);
  const triggerLabel = shell?.isCompact ? '打开导航' : '展开侧栏';
  const toggleSidebar = usePersistCallback(() => {
    shell?.toggleSidebar();
  });

  return (
    <div
      data-slot="page-header"
      data-variant={props.variant ?? 'list'}
      className="@container shrink-0"
    >
      <header
        className={cn(
          'flex h-(--baton-page-header-height) items-center gap-3 border-b border-border bg-card px-(--baton-page-padding-x)',
          isMacDrag && 'baton-drag-region',
          needsInset && 'pl-(--baton-mac-traffic-light-width)',
        )}
      >
        {(showTrigger || leading) && (
          <div className="flex shrink-0 items-center gap-1.5">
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
          </div>
        )}
        {props.variant === 'detail' ? (
          <div className="min-w-0 flex-1">
            <Breadcrumb
              items={props.breadcrumbs}
              current={props.title}
              label={props.breadcrumbLabel}
              singleLine
            />
          </div>
        ) : (
          <>
            <div className="flex min-w-0 shrink-1 items-center gap-2">
              {props.scope ? (
                <PageHeaderScopeSwitcher
                  title={props.title}
                  icon={props.icon}
                  scope={props.scope}
                />
              ) : (
                <>
                  {props.icon && (
                    <span aria-hidden="true" className="shrink-0 [&>svg]:size-4">
                      {props.icon}
                    </span>
                  )}
                  <h1 className="truncate text-section font-medium">{props.title}</h1>
                </>
              )}
            </div>
            {props.filters && !shell?.isCompact && (
              <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 @min-[36rem]:flex">
                {props.filters}
              </div>
            )}
          </>
        )}
        {actions && <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
      {toolbar && (
        <div
          data-slot="page-header-toolbar"
          className="flex min-h-(--baton-page-header-height) flex-wrap items-center gap-2 border-b border-border bg-card px-(--baton-page-padding-x) py-1.5"
        >
          {toolbar}
        </div>
      )}
    </div>
  );
});
