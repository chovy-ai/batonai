import { memo, type ReactNode } from 'react';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { Breadcrumb, type BreadcrumbItem } from '../breadcrumb/breadcrumb';
import { Separator } from '../separator/separator';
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
  density?: 'default' | 'compact' | 'identity';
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

const DENSITY_CLASSES = {
  default: {
    titleRow: 'flex min-w-0 shrink-1 items-center gap-2',
    icon: 'shrink-0 [&>svg]:size-4',
    title: 'truncate text-body font-medium',
    actions: 'ml-auto flex shrink-0 items-center gap-1.5',
  },
  compact: {
    titleRow: 'flex min-w-0 shrink-1 items-center gap-1.5',
    icon: 'shrink-0 text-muted-foreground [&>svg]:size-4',
    title: 'truncate text-task-section leading-5 font-medium',
    actions: 'ml-auto flex shrink-0 items-center gap-1',
  },
} as const;

export const PageHeader = memo(function PageHeader(props: PageHeaderProps) {
  const { actions, toolbar, leading, density = 'default' } = props;
  const isCompact = density !== 'default';
  const classes = DENSITY_CLASSES[isCompact ? 'compact' : 'default'];
  const shell = useAppShellContext();
  const compactPadding =
    density === 'identity'
      ? 'pl-5 pr-4 ring-shadow-bottom'
      : `pl-(--baton-page-padding-x) ${props.variant === 'detail' ? 'pr-3.5' : 'pr-4'}`;

  return (
    <div
      data-slot="page-header"
      data-variant={props.variant ?? 'list'}
      className="@container shrink-0"
    >
      <header
        className={
          isCompact
            ? `relative flex h-(--baton-page-header-height) items-center gap-2 bg-card ${compactPadding}`
            : 'flex h-(--baton-page-header-height) items-center gap-3 ring-shadow-bottom bg-card px-(--baton-page-padding-x)'
        }
      >
        {leading && (
          <div
            className={`flex shrink-0 items-center gap-1.5 ${isCompact && props.variant === 'detail' ? '-mr-1' : ''}`}
          >
            {leading}
          </div>
        )}
        {props.variant === 'detail' ? (
          <div className="min-w-0 flex-1">
            <Breadcrumb
              items={props.breadcrumbs}
              current={props.title}
              currentIcon={props.currentIcon}
              label={props.breadcrumbLabel}
              separator={props.breadcrumbSeparator}
              currentMono={props.currentMono}
              size={density}
              singleLine
            />
          </div>
        ) : (
          <>
            <div className={classes.titleRow}>
              {props.scope ? (
                <PageHeaderScopeSwitcher
                  title={props.title}
                  icon={props.icon}
                  scope={props.scope}
                  compact={isCompact}
                />
              ) : (
                <>
                  {props.icon && (
                    <span aria-hidden="true" className={classes.icon}>
                      {props.icon}
                    </span>
                  )}
                  <h1 className={classes.title}>{props.title}</h1>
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
        {actions && <div className={classes.actions}>{actions}</div>}
        {isCompact && density !== 'identity' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0">
            <Separator tone="subtle" />
          </div>
        )}
      </header>
      {toolbar && (
        <div
          data-slot="page-header-toolbar"
          className={
            isCompact
              ? 'relative flex h-10 flex-wrap items-center gap-2 bg-sidebar px-(--baton-page-padding-x)'
              : 'flex min-h-(--baton-page-header-height) flex-wrap items-center gap-2 ring-shadow-bottom bg-sidebar px-(--baton-page-padding-x) py-1.5'
          }
        >
          {toolbar}
          {isCompact && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0">
              <Separator tone="subtle" />
            </div>
          )}
        </div>
      )}
    </div>
  );
});
