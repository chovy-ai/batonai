import { type ComponentProps, memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface PullRequestChecksStatusLineProps extends Omit<ComponentProps<'span'>, 'children'> {
  readonly icon: ReactNode;
  readonly label: ReactNode;
}

export const PullRequestChecksStatusLine = memo(function PullRequestChecksStatusLine({
  icon,
  label,
  className,
  ...props
}: PullRequestChecksStatusLineProps) {
  return (
    <span
      className={cn(
        'ml-auto flex h-4 min-w-0 flex-1 flex-wrap content-start items-center justify-end gap-x-1.5 overflow-hidden text-xs',
        className,
      )}
      {...props}
    >
      {icon}
      <span className="whitespace-nowrap">{label}</span>
    </span>
  );
});
