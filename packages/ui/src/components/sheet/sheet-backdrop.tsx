import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const SheetBackdrop = memo(function SheetBackdrop({
  className,
  ...props
}: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      className={cn(
        'fixed inset-0 z-(--baton-z-sheet) bg-background/60 backdrop-blur-xs transition-all duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0',
        className,
      )}
      data-slot="sheet-backdrop"
      {...props}
    />
  );
});
