import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const AlertDialogDescription = memo(function AlertDialogDescription({
  className,
  ...props
}: AlertDialogPrimitive.Description.Props) {
  return (
    <AlertDialogPrimitive.Description
      className={cn(
        'wrap-anywhere max-h-[min(24rem,60dvh)] min-h-0 overflow-y-auto overscroll-contain text-muted-foreground text-sm select-text',
        className,
      )}
      data-slot="alert-dialog-description"
      {...props}
    />
  );
});
