import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const AlertTitle = memo(function AlertTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('font-medium', className)} data-slot="alert-title" {...props} />;
});

AlertTitle.displayName = 'AlertTitle';
