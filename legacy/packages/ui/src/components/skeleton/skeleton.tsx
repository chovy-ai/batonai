import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

const shapes = {
  line: 'h-4 w-full rounded-md',
  block: 'h-16 w-full rounded-lg',
  avatar: 'size-8 shrink-0 rounded-full',
  row: 'h-(--baton-row-height) w-full rounded-md',
};

interface SkeletonProps extends Pick<ComponentProps<'div'>, 'id'> {
  shape?: keyof typeof shapes;
}

export const Skeleton = memo(function Skeleton({ shape = 'line', ...props }: SkeletonProps) {
  return (
    <div
      {...props}
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        'bg-muted motion-safe:animate-pulse forced-colors:-outline-offset-1 forced-colors:outline-1',
        shapes[shape],
      )}
    />
  );
});
