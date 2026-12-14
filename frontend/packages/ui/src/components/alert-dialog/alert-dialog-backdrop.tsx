import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { DIALOG_BACKDROP_CLASS } from '../dialog/dialog-backdrop-class';

export const AlertDialogBackdrop = memo(function AlertDialogBackdrop({
  className,
  ...props
}: AlertDialogPrimitive.Backdrop.Props) {
  return (
    <AlertDialogPrimitive.Backdrop
      forceRender
      className={cn(DIALOG_BACKDROP_CLASS, className)}
      data-slot="alert-dialog-backdrop"
      {...props}
    />
  );
});
