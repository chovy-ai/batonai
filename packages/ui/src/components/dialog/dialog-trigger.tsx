import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';

export const DialogTrigger = memo(function DialogTrigger(props: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
});
