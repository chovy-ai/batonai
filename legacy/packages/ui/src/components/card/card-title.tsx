import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const CardTitle = memo(function CardTitle({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div {...props} data-slot="card-title" className={cn('text-heading font-medium', className)} />
  );
});
