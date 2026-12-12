import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const EmptyTitle = memo(function EmptyTitle({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('font-semibold text-xl', className)} data-slot="empty-title" {...props} />
  );
});
