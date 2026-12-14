import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface PullRequestMetaRowProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly children: ReactNode;
  readonly className?: string;
}

export const PullRequestMetaRow = memo(function PullRequestMetaRow({
  icon,
  label,
  children,
  className,
}: PullRequestMetaRowProps) {
  return (
    <div
      className={cn(
        'grid min-h-7 min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 text-xs sm:min-h-6',
        className,
      )}
    >
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        <span>{label}</span>
      </span>
      <span className="min-w-0 text-foreground">{children}</span>
    </div>
  );
});
