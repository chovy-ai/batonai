import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const SheetTitle = memo(function SheetTitle({
  className,
  ...props
}: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      className={cn('font-semibold text-xl leading-snug', className)}
      data-slot="sheet-title"
      {...props}
    />
  );
});
