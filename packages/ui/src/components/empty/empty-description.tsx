import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const EmptyDescription = memo(function EmptyDescription({
  className,
  ...props
}: ComponentProps<'p'>) {
  return (
    <div
      className={cn(
        'text-muted-foreground text-sm [&>a:hover]:text-primary [&>a]:underline [&>a]:underline-offset-4 [[data-slot=empty-title]+&]:mt-1 [[data-slot=empty-description]+&]:mt-1',
        className,
      )}
      data-slot="empty-description"
      {...props}
    />
  );
});
