import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const AlertAction = memo(function AlertAction({
  className,
  ...props
}: ComponentProps<'div'>) {
  return <div className={cn('flex gap-1', className)} data-slot="alert-action" {...props} />;
});

AlertAction.displayName = 'AlertAction';
