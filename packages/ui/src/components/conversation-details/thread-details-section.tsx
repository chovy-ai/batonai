import { type ComponentProps, memo, type ReactNode, useId } from 'react';
import { cn } from '../../lib/cn';

export interface ThreadDetailsSectionProps
  extends Omit<ComponentProps<'div'>, 'className' | 'style' | 'title' | 'aria-labelledby'> {
  readonly headingId: string;
  readonly title: string;
  readonly actions?: ReactNode;
  readonly separated?: boolean;
  readonly showHeading?: boolean;
  readonly children: ReactNode;
}

export const ThreadDetailsSection = memo(function ThreadDetailsSection({
  headingId,
  title,
  actions,
  separated = true,
  showHeading = true,
  children,
  ...props
}: ThreadDetailsSectionProps) {
  const uniqueSuffix = useId();
  const resolvedHeadingId = `${headingId}-${uniqueSuffix}`;

  return (
    <div
      {...props}
      data-slot="thread-details-section"
      className={cn(
        'px-2 pt-2 pb-2.5 has-[>div:last-child:empty]:hidden',
        separated &&
          'border-border/65 [[data-slot=thread-details-section]:not(:has(>div:last-child:empty))~&]:border-t',
      )}
    >
      <div
        className={cn(
          'mb-1 flex min-h-8 min-w-0 items-center justify-between gap-2 px-2.5',
          !showHeading && 'hidden',
        )}
      >
        <h3
          id={resolvedHeadingId}
          className="min-w-0 truncate text-2xs font-medium text-muted-foreground select-none"
        >
          {title}
        </h3>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
});
