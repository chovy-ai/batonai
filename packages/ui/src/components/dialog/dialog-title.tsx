import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const DialogTitle = memo(function DialogTitle({
  className,
  ...props
}: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      className={cn('wrap-anywhere font-semibold text-xl leading-snug', className)}
      data-slot="dialog-title"
      {...props}
    />
  );
});
