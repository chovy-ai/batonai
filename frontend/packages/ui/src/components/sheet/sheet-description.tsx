import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const SheetDescription = memo(function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      className={cn('text-muted-foreground text-sm', className)}
      data-slot="sheet-description"
      {...props}
    />
  );
});
