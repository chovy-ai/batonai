import { Children, isValidElement, memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface PullRequestMetaLineProps {
  readonly children: ReactNode;
  readonly className?: string;
}

function separatorKey(segment: ReactNode, index: number): string {
  return `sep:${isValidElement(segment) && segment.key !== null ? String(segment.key) : String(index)}`;
}

export const PullRequestMetaLine = memo(function PullRequestMetaLine({
  children,
  className,
}: PullRequestMetaLineProps) {
  const segments = Children.toArray(children);
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', className)}>
      {segments.flatMap((segment, index) =>
        index === 0
          ? segment
          : [
              <span
                aria-hidden
                className="shrink-0 text-muted-foreground/50"
                key={separatorKey(segment, index)}
              >
                ·
              </span>,
              segment,
            ],
      )}
    </span>
  );
});
