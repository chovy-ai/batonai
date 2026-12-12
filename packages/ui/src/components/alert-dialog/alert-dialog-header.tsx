import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const AlertDialogHeader = memo(function AlertDialogHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-col gap-2 p-6 text-center max-sm:pb-4 sm:text-left',
        className,
      )}
      data-slot="alert-dialog-header"
      {...props}
    />
  );
});
