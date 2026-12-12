import { Dialog as CommandDialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { DIALOG_BACKDROP_CLASS } from '../dialog/dialog-backdrop-class';

export const CommandDialogBackdrop = memo(function CommandDialogBackdrop({
  className,
  ...props
}: CommandDialogPrimitive.Backdrop.Props) {
  return (
    <CommandDialogPrimitive.Backdrop
      className={cn(DIALOG_BACKDROP_CLASS, 'data-ending-style:pointer-events-none', className)}
      data-slot="command-dialog-backdrop"
      {...props}
    />
  );
});
