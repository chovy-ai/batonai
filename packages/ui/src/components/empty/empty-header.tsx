import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const EmptyHeader = memo(function EmptyHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex max-w-sm flex-col items-center text-center', className)}
      data-slot="empty-header"
      {...props}
    />
  );
});
