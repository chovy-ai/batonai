import { memo, type ReactNode } from 'react';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { Breadcrumb, type BreadcrumbItem } from '../breadcrumb/breadcrumb';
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
  /** Compact density tightens toolbar height and uses the card surface for high-density views. */
  density?: 'default' | 'compact';
}

interface ListPageHeaderProps extends PageHeaderBaseProps {
  variant?: 'list';
  title: string;
  icon?: ReactNode;
  /** Optional inline suffix rendered immediately after the page title (e.g. a status pill). */
  titleSuffix?: ReactNode;
  /** Turns the header title into a scope switcher dropdown while preserving the page h1 landmark. */
  scope?: PageHeaderScope;
  filters?: ReactNode;
  breadcrumbs?: never;
  breadcrumbLabel?: never;
  breadcrumbSeparator?: never;
  currentMono?: never;
}

interface DetailPageHeaderProps extends PageHeaderBaseProps {
  variant: 'detail';
  /** Parent breadcrumb trail; may be empty when no parent link is shown. */
  breadcrumbs: readonly BreadcrumbItem[];
  /** Current object title rendered as the active breadcrumb item (does not emit an h1). */
  title: string;
  /** Accessible label for the breadcrumb navigation landmark. */
  breadcrumbLabel?: string;
  breadcrumbSeparator?: 'chevron' | 'slash';
  currentMono?: boolean;
  currentIcon?: ReactNode;
  icon?: never;
  titleSuffix?: never;
  scope?: never;
  filters?: never;
}

export type PageHeaderProps = ListPageHeaderProps | DetailPageHeaderProps;

export const PageHeader = memo(function PageHeader(props: PageHeaderProps) {
  const { actions, toolbar, leading, density = 'default' } = props;
  const isCompact = density === 'compact';
  const shell = useAppShellContext();

  return (
    <div
      data-slot="page-header"
      data-variant={props.variant ?? 'list'}
      className="@container shrink-0"
    >
      <header
        className={
          isCompact
            ? 'flex h-(--baton-page-header-height) items-center gap-2 border-b border-divider bg-card px-(--baton-page-padding-x)'
            : 'flex h-(--baton-page-header-height) items-center gap-3 border-b border-divider bg-card px-(--baton-page-padding-x)'
        }
      >
        {leading && <div className="flex shrink-0 items-center gap-1.5">{leading}</div>}
        {props.variant === 'detail' ? (
          <div className="min-w-0 flex-1">
            <Breadcrumb
              items={props.breadcrumbs}
              current={props.title}
              currentIcon={props.currentIcon}
              label={props.breadcrumbLabel}
              separator={props.breadcrumbSeparator}
              currentMono={props.currentMono}
              size={props.breadcrumbSeparator === 'slash' ? 'compact' : 'default'}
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
                    <span
                      aria-hidden="true"
                      className={
                        isCompact
                          ? 'shrink-0 text-muted-foreground [&>svg]:size-4'
                          : 'shrink-0 [&>svg]:size-4'
                      }
                    >
                      {props.icon}
                    </span>
                  )}
                  <h1 className="truncate text-body font-medium">{props.title}</h1>
                </>
              )}
              {props.titleSuffix}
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
          className={
            isCompact
              ? 'flex h-10 flex-wrap items-center gap-2 border-b border-divider bg-sidebar px-(--baton-page-padding-x)'
              : 'flex min-h-(--baton-page-header-height) flex-wrap items-center gap-2 border-b border-border bg-sidebar px-(--baton-page-padding-x) py-1.5'
          }
        >
          {toolbar}
        </div>
      )}
    </div>
  );
});
