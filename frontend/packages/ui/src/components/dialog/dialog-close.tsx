import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';

export const DialogClose = memo(function DialogClose(props: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
});
