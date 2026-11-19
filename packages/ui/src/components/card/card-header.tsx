import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const CardHeader = memo(function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="card-header"
      className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4', className)}
    />
  );
});
