import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { memo } from 'react';

export const AlertDialogClose = memo(function AlertDialogClose(
  props: AlertDialogPrimitive.Close.Props,
) {
  return <AlertDialogPrimitive.Close data-slot="alert-dialog-close" {...props} />;
});
