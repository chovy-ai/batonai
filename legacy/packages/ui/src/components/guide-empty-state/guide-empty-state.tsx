import { memo, type ReactNode, useId } from 'react';

export interface GuideEmptyStateProps {
  label: string;
  icon?: ReactNode;
  title: string;
  description: ReactNode;
  action: ReactNode;
  secondaryAction?: ReactNode;
  footer?: ReactNode;
  columns?: readonly string[];
  illustration: ReactNode;
}

export const GuideEmptyState = memo(function GuideEmptyState({
  label,
  icon,
  title,
  description,
  action,
  secondaryAction,
  footer,
  columns,
  illustration,
}: GuideEmptyStateProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      data-slot="guide-empty-state"
      className="@container flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {columns && columns.length > 0 && (
        <div
          aria-hidden="true"
          className="hidden h-9 shrink-0 items-center gap-4 ring-shadow-divider-bottom px-4 text-caption text-muted-foreground @2xl:grid"
          style={{
            gridTemplateColumns: `minmax(0, 2fr) ${columns
              .slice(1)
              .map(() => 'minmax(0, 1fr)')
              .join(' ')}`,
          }}
        >
          {columns.map((column) => (
            <span key={column} className="truncate">
              {column}
            </span>
          ))}
        </div>
      )}
      <div className="baton-scrollbar flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div className="m-auto flex w-full max-w-4xl flex-col items-stretch gap-6 px-6 py-8 @3xl:flex-row @3xl:items-center @3xl:gap-10 @3xl:px-10">
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <span className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
              {icon && (
                <span aria-hidden="true" className="[&_svg]:size-3.5">
                  {icon}
                </span>
              )}
              {label}
            </span>
            <h2 id={titleId} className="mt-2 text-heading font-semibold text-balance">
              {title}
            </h2>
            <div className="mt-2 max-w-md text-body leading-relaxed text-muted-foreground">
              {description}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {action}
              {secondaryAction}
            </div>
            {footer && <div className="mt-5 w-full max-w-sm">{footer}</div>}
          </div>
          <div className="mx-auto w-full min-w-0 max-w-90 shrink-0">{illustration}</div>
        </div>
      </div>
    </section>
  );
});
