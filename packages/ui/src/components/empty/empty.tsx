import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface EmptyProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  density?: 'default' | 'compact' | 'inline';
}

export const Empty = memo(function Empty({
  title,
  description,
  icon,
  action,
  density = 'default',
}: EmptyProps) {
  return (
    <div
      data-slot="empty"
      data-density={density}
      className={cn(
        'flex min-w-0 items-center gap-3',
        density === 'inline'
          ? 'flex-wrap rounded-lg border border-dashed border-border px-3 py-2'
          : 'flex-col text-center',
        density === 'default' && 'px-4 py-12',
        density === 'compact' && 'px-3 py-6',
      )}
    >
      {icon && (
        <span aria-hidden="true" className="shrink-0 text-muted-foreground [&>svg]:size-5">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <p className="text-label font-medium">{title}</p>
        {description && <p className="mt-1 text-caption text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
});
