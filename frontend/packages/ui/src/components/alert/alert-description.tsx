import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const AlertDescription = memo(function AlertDescription({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col gap-2.5 text-muted-foreground', className)}
      data-slot="alert-description"
      {...props}
    />
  );
});

AlertDescription.displayName = 'AlertDescription';
