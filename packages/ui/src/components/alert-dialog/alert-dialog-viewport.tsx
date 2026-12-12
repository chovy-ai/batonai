import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const AlertDialogViewport = memo(function AlertDialogViewport({
  className,
  ...props
}: AlertDialogPrimitive.Viewport.Props) {
  return (
    <AlertDialogPrimitive.Viewport
      className={cn(
        'fixed inset-0 z-50 grid grid-rows-[1fr_auto_1fr] justify-items-center p-4',
        className,
      )}
      data-slot="alert-dialog-viewport"
      {...props}
    />
  );
});
