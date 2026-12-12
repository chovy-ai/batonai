import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const CardAction = memo(function CardAction({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} data-slot="card-action" className={cn('col-start-2', className)} />;
});
