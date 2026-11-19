import { DropdownMenu as Primitive } from 'radix-ui';
import { memo, type ReactNode } from 'react';
import { Check, ChevronDown } from '../icons';
import { cn } from '../lib/cn';
import { Breadcrumb, type BreadcrumbItem } from './breadcrumb';
import { floatingMenuStyle, menuItemStyle } from './overlay-styles';

export interface PageHeaderScopeOption {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface PageHeaderScope {
  value: string;
  options: readonly PageHeaderScopeOption[];
  onValueChange: (value: string) => void;
  /** Accessible name for the scope switcher trigger. Defaults to '切换范围'. */
  label?: string;
}

interface PageHeaderBaseProps {
  actions?: ReactNode;
  /** Optional toolbar rendered below the main header row using matching padding and height tokens. */
  toolbar?: ReactNode;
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

const ScopeSwitcher = memo(function ScopeSwitcher({
  title,
  icon,
  scope,
}: {
  title: string;
  icon?: ReactNode;
  scope: PageHeaderScope;
}) {
  const triggerLabel = scope.label ? `${scope.label}：${title}` : `切换范围：${title}`;

  return (
    <h1 className="flex min-w-0">
      <Primitive.Root>
        <Primitive.Trigger asChild>
          <button
            type="button"
            aria-label={triggerLabel}
            data-slot="page-header-scope"
            className="-ml-1.5 inline-flex h-(--baton-control-height-sm) max-w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 text-section font-medium text-foreground motion-safe:transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=open]:bg-muted"
          >
            {icon && (
              <span aria-hidden="true" className="shrink-0 [&>svg]:size-4">
                {icon}
              </span>
            )}
            <span className="truncate">{title}</span>
            <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </button>
        </Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content
            align="start"
            sideOffset={6}
            collisionPadding={8}
            data-slot="page-header-scope-menu"
            className={cn(
              floatingMenuStyle,
              'baton-scrollbar max-h-(--radix-dropdown-menu-content-available-height) min-w-44 overflow-y-auto overscroll-contain',
            )}
          >
            <Primitive.RadioGroup value={scope.value} onValueChange={scope.onValueChange}>
              {scope.options.map((option) => (
                <Primitive.RadioItem
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    menuItemStyle,
                    'data-[state=checked]:bg-selection data-[state=checked]:font-medium data-[state=checked]:data-highlighted:bg-selection-hover',
                  )}
                >
                  {option.icon && (
                    <span aria-hidden="true" className="shrink-0 [&>svg]:size-3.5">
                      {option.icon}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  <Primitive.ItemIndicator className="ml-auto shrink-0">
                    <Check size={14} aria-hidden="true" />
                  </Primitive.ItemIndicator>
                </Primitive.RadioItem>
              ))}
            </Primitive.RadioGroup>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </h1>
  );
});

export const PageHeader = memo(function PageHeader(props: PageHeaderProps) {
  const { actions, toolbar } = props;

  return (
    <div data-slot="page-header" data-variant={props.variant ?? 'list'} className="@container">
      <header className="flex h-(--baton-page-header-height) items-center gap-3 border-b border-border bg-card px-(--baton-page-padding-x)">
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
                <ScopeSwitcher title={props.title} icon={props.icon} scope={props.scope} />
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
            {props.filters && (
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
