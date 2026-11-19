import { memo, type ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  icon?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
}

export const PageHeader = memo(function PageHeader({
  title,
  icon,
  filters,
  actions,
}: PageHeaderProps) {
  return (
    <div data-slot="page-header" className="@container">
      <header className="flex h-(--baton-page-header-height) items-center gap-3 border-b border-border bg-card px-(--baton-page-padding-x)">
        <div className="flex min-w-0 shrink-1 items-center gap-2">
          {icon && (
            <span aria-hidden="true" className="shrink-0 [&>svg]:size-4">
              {icon}
            </span>
          )}
          <h1 className="truncate text-section font-semibold">{title}</h1>
        </div>
        {filters && (
          <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 @min-[36rem]:flex">
            {filters}
          </div>
        )}
        {actions && <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
    </div>
  );
});
