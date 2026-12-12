import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const AlertDialogTitle = memo(function AlertDialogTitle({
  className,
  ...props
}: AlertDialogPrimitive.Title.Props) {
  return (
    <AlertDialogPrimitive.Title
      className={cn('wrap-anywhere shrink-0 font-semibold text-xl leading-snug', className)}
      data-slot="alert-dialog-title"
      {...props}
    />
  );
});
