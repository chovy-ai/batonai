import { memo, type ReactNode, useId } from 'react';
import { cn } from '../../lib/cn';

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

const rows = Array.from({ length: 12 }, (_, index) => index);
const widths = ['w-40', 'w-28', 'w-36', 'w-24', 'w-32', 'w-20'];
const defaultColumns = ['', '', '', '', ''];

export const GuideEmptyState = memo(function GuideEmptyState({
  label,
  icon,
  title,
  description,
  action,
  secondaryAction,
  footer,
  columns = defaultColumns,
  illustration,
}: GuideEmptyStateProps) {
  const titleId = useId();
  const grid = {
    gridTemplateColumns: `minmax(12rem, 2fr) repeat(${Math.max(1, columns.length - 1)}, minmax(6rem, 1fr))`,
  };

  return (
    <section
      aria-labelledby={titleId}
      data-slot="guide-empty-state"
      className="@container relative isolate flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div
        aria-hidden="true"
        inert
        className="pointer-events-none absolute inset-0 -z-10 mask-b-from-0% mask-b-to-70% px-4"
      >
        <div
          className="grid h-9 items-center gap-4 border-b border-border text-caption text-muted-foreground"
          style={grid}
        >
          {columns.map((column, index) => (
            <span key={index} className="truncate">
              {column}
            </span>
          ))}
        </div>
        {rows.map((row) => (
          <div key={row} className="grid h-9 items-center gap-4 opacity-60" style={grid}>
            {columns.map((_, index) => (
              <span key={index} className="flex items-center gap-2">
                {index === 0 && <span className="size-5 shrink-0 rounded-md bg-muted" />}
                <span
                  className={cn(
                    'h-2.5 rounded-full bg-muted',
                    index ? 'w-16' : widths[row % widths.length],
                  )}
                />
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="baton-scrollbar flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div className="m-auto flex w-full max-w-5xl flex-col items-stretch gap-10 px-6 py-12 @3xl:flex-row @3xl:items-center @3xl:gap-12 @3xl:px-10 @5xl:gap-20">
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-selection px-2.5 py-1 text-caption font-medium text-link">
              {icon}
              {label}
            </span>
            <h2
              id={titleId}
              className="mt-4 text-heading font-semibold text-balance @xl:text-display"
            >
              {title}
            </h2>
            <div className="mt-3 max-w-md text-section/6 text-muted-foreground">{description}</div>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {action}
              {secondaryAction}
            </div>
            {footer && <div className="mt-8 w-full max-w-sm">{footer}</div>}
          </div>
          <div className="mx-auto w-full min-w-0 max-w-90 shrink-0">{illustration}</div>
        </div>
      </div>
    </section>
  );
});
