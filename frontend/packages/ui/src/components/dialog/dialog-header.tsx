import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const DialogHeader = memo(function DialogHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 p-6 in-[[data-slot=dialog-popup]:has([data-slot=dialog-panel])]:pb-3 max-sm:pb-4',
        className,
      )}
      data-slot="dialog-header"
      {...props}
    />
  );
});
